import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  getDb,
  getAllMeetings,
  getMeetingById,
  createMeeting,
  deleteMeeting,
  getMessages,
  addMessage
} from './src/server/db.js';
import { Participant, Message, SocketEvent, WhiteboardStroke } from './src/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

interface RoomState {
  participants: Map<string, Participant>;
  whiteboardStrokes: WhiteboardStroke[];
  screenSharingId: string | null;
}

const activeRooms = new Map<string, RoomState>();

// No mock participants pool or mock chats pool to ensure only real connections are displayed.

async function startServer() {
  const app = express();
  app.use(express.json());

  // Initialize SQLite Database
  await getDb();

  // ==========================================
  // REST API Endpoints
  // ==========================================

  // Get all meetings (both upcoming and past)
  app.get('/api/meetings', async (req, res) => {
    try {
      const meetings = await getAllMeetings();
      res.json(meetings);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: 'Failed to retrieve meetings from SQLite' });
    }
  });

  // Get single meeting by ID
  app.get('/api/meetings/:id', async (req, res) => {
    try {
      const meeting = await getMeetingById(req.params.id);
      if (!meeting) {
        return res.status(404).json({ error: 'Meeting not found' });
      }
      res.json(meeting);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: 'Failed to retrieve meeting details' });
    }
  });

  // Create a new meeting (Instant or Scheduled)
  app.post('/api/meetings', async (req, res) => {
    try {
      const { title, description, scheduledTime, durationMinutes, isInstant, meetingId } = req.body;
      
      if (!title || !meetingId) {
        return res.status(400).json({ error: 'Title and meetingId are required' });
      }

      const newMeeting = await createMeeting({
        meetingId,
        title,
        description: description || '',
        scheduledTime: scheduledTime || null,
        durationMinutes: Number(durationMinutes) || 40,
        isInstant: !!isInstant
      });

      res.status(201).json(newMeeting);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: 'Failed to save meeting to SQLite' });
    }
  });

  // Delete a meeting
  app.delete('/api/meetings/:id', async (req, res) => {
    try {
      const success = await deleteMeeting(req.params.id);
      if (!success) {
        return res.status(404).json({ error: 'Meeting not found' });
      }
      res.json({ success: true });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: 'Failed to delete meeting' });
    }
  });

  // Get past message log
  app.get('/api/meetings/:id/messages', async (req, res) => {
    try {
      const messages = await getMessages(req.params.id);
      res.json(messages);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: 'Failed to retrieve message logs' });
    }
  });

  // Create HTTP server
  const server = http.createServer(app);

  // ==========================================
  // WebSockets signaling for real-time meeting
  // ==========================================
  const wss = new WebSocketServer({ noServer: true });

  // Handle server upgrades
  server.on('upgrade', (request, socket, head) => {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  // Map to store which socket belongs to which meeting and sender ID
  const socketMetadata = new Map<WebSocket, { meetingId: string; senderId: string }>();

  wss.on('connection', (ws: WebSocket) => {
    console.log('New real-time client connected via WebSocket');

    ws.on('message', async (messageData: string) => {
      try {
        const event: SocketEvent = JSON.parse(messageData);
        const { type, meetingId, senderId, payload } = event;

        switch (type) {
          case 'join': {
            // Store metadata
            socketMetadata.set(ws, { meetingId, senderId });

            // Initialize room state if it doesn't exist
            if (!activeRooms.has(meetingId)) {
              activeRooms.set(meetingId, {
                participants: new Map<string, Participant>(),
                whiteboardStrokes: [],
                screenSharingId: null
              });
            }

            const room = activeRooms.get(meetingId)!;

            // Set current client's participant object
            // The first participant in an empty or new room becomes host
            const isFirst = room.participants.size === 0;

            const newParticipant: Participant = {
              id: senderId,
              displayName: payload.displayName || 'Guest User',
              isHost: isFirst, // Automatically make the first joiner the host
              audioMuted: !!payload.audioMuted,
              videoMuted: !!payload.videoMuted,
              handRaised: false,
              isScreenSharing: false,
              joinedAt: new Date().toISOString(),
              avatarSeed: Math.floor(Math.random() * 100),
              isMock: false,
              speaking: false
            };

            room.participants.set(senderId, newParticipant);

            // Broadcast join event to all other clients in the room
            broadcastToRoom(meetingId, {
              type: 'participant_joined',
              meetingId,
              senderId,
              payload: newParticipant
            });

            // Send initial state to the joining client
            ws.send(JSON.stringify({
              type: 'participant_list',
              meetingId,
              senderId: 'server',
              payload: {
                participants: Array.from(room.participants.values()),
                whiteboardStrokes: room.whiteboardStrokes,
                screenSharingId: room.screenSharingId
              }
            }));

            // Send system message
            const sysMsg: Message = {
              id: `sys-${Date.now()}`,
              meetingId,
              senderId: 'system',
              senderName: 'System',
              text: `${newParticipant.displayName} has joined the meeting.`,
              timestamp: new Date().toISOString(),
              isSystem: true
            };
            broadcastToRoom(meetingId, {
              type: 'chat_message',
              meetingId,
              senderId: 'system',
              payload: sysMsg
            });
            break;
          }

          case 'participant_update': {
            const room = activeRooms.get(meetingId);
            if (room && room.participants.has(senderId)) {
              const current = room.participants.get(senderId)!;
              const updated = { ...current, ...payload };
              room.participants.set(senderId, updated);

              // Broadcast update to everyone
              broadcastToRoom(meetingId, {
                type: 'participant_update',
                meetingId,
                senderId,
                payload: updated
              });
            }
            break;
          }

          case 'chat_message': {
            const room = activeRooms.get(meetingId);
            if (room) {
              const chatMsg: Message = {
                id: `chat-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
                meetingId,
                senderId,
                senderName: payload.senderName,
                text: payload.text,
                timestamp: new Date().toISOString()
              };

              // Persist message in database
              try {
                await addMessage(chatMsg);
              } catch (dbErr) {
                console.error('Failed to persist chat message:', dbErr);
              }

              // Broadcast message
              broadcastToRoom(meetingId, {
                type: 'chat_message',
                meetingId,
                senderId,
                payload: chatMsg
              });
            }
            break;
          }

          case 'whiteboard_stroke': {
            const room = activeRooms.get(meetingId);
            if (room) {
              room.whiteboardStrokes.push(payload);
              // Broadcast stroke to everyone except sender
              broadcastToRoom(meetingId, {
                type: 'whiteboard_stroke',
                meetingId,
                senderId,
                payload
              }, senderId);
            }
            break;
          }

          case 'whiteboard_clear': {
            const room = activeRooms.get(meetingId);
            if (room) {
              room.whiteboardStrokes = [];
              broadcastToRoom(meetingId, {
                type: 'whiteboard_clear',
                meetingId,
                senderId,
                payload: null
              });
            }
            break;
          }

          case 'host_control': {
            const room = activeRooms.get(meetingId);
            if (room) {
              const sender = room.participants.get(senderId);
              // Ensure sender is the host before applying host control
              if (sender && sender.isHost) {
                const { action, targetId } = payload;
                if (action === 'mute_all') {
                  // Mute audio for all participants (real and mock)
                  room.participants.forEach((p, pid) => {
                    if (pid !== senderId) {
                      p.audioMuted = true;
                      broadcastToRoom(meetingId, {
                        type: 'participant_update',
                        meetingId,
                        senderId: 'server',
                        payload: p
                      });
                    }
                  });

                  // Broadcast mute_all command to force client mics to mute
                  broadcastToRoom(meetingId, {
                    type: 'mute_all',
                    meetingId,
                    senderId,
                    payload: null
                  });
                } else if (action === 'kick' && targetId) {
                  const targetParticipant = room.participants.get(targetId);
                  if (targetParticipant) {
                    // Send system warning
                    const sysMsg: Message = {
                      id: `sys-${Date.now()}`,
                      meetingId,
                      senderId: 'system',
                      senderName: 'System',
                      text: `${targetParticipant.displayName} was removed by the host.`,
                      timestamp: new Date().toISOString(),
                      isSystem: true
                    };
                    broadcastToRoom(meetingId, {
                      type: 'chat_message',
                      meetingId,
                      senderId: 'system',
                      payload: sysMsg
                    });

                    // Remove participant
                    room.participants.delete(targetId);

                    // Broadcast kick command
                    broadcastToRoom(meetingId, {
                      type: 'kick',
                      meetingId,
                      senderId,
                      payload: { targetId }
                    });
                  }
                }
              }
            }
            break;
          }

          case 'screen_share_toggle': {
            const room = activeRooms.get(meetingId);
            if (room) {
              const { isSharing } = payload;
              if (isSharing) {
                // If someone else is already sharing, toggle them off
                if (room.screenSharingId && room.screenSharingId !== senderId) {
                  const pastSharer = room.participants.get(room.screenSharingId);
                  if (pastSharer) {
                    pastSharer.isScreenSharing = false;
                    broadcastToRoom(meetingId, {
                      type: 'participant_update',
                      meetingId,
                      senderId: 'server',
                      payload: pastSharer
                    });
                  }
                }
                room.screenSharingId = senderId;
              } else {
                if (room.screenSharingId === senderId) {
                  room.screenSharingId = null;
                }
              }

              const participant = room.participants.get(senderId);
              if (participant) {
                participant.isScreenSharing = isSharing;
                broadcastToRoom(meetingId, {
                  type: 'participant_update',
                  meetingId,
                  senderId,
                  payload: participant
                });
              }

              broadcastToRoom(meetingId, {
                type: 'screen_share_toggle',
                meetingId,
                senderId,
                payload: { screenSharingId: room.screenSharingId }
              });
            }
            break;
          }
        }
      } catch (err) {
        console.error('Error handling WebSocket message:', err);
      }
    });

    ws.on('close', () => {
      const meta = socketMetadata.get(ws);
      if (meta) {
        const { meetingId, senderId } = meta;
        socketMetadata.delete(ws);

        const room = activeRooms.get(meetingId);
        if (room) {
          const participant = room.participants.get(senderId);
          if (participant) {
            // Remove participant
            room.participants.delete(senderId);

            // If the host left, assign host to the next participant
            if (participant.isHost) {
              const remaining = Array.from(room.participants.values())[0];
              if (remaining) {
                remaining.isHost = true;
                broadcastToRoom(meetingId, {
                  type: 'participant_update',
                  meetingId,
                  senderId: 'server',
                  payload: remaining
                });
              }
            }

            // Broadcast departure
            broadcastToRoom(meetingId, {
              type: 'participant_left',
              meetingId,
              senderId,
              payload: { id: senderId }
            });

            // Send system message
            const sysMsg: Message = {
              id: `sys-${Date.now()}`,
              meetingId,
              senderId: 'system',
              senderName: 'System',
              text: `${participant.displayName} has left the meeting.`,
              timestamp: new Date().toISOString(),
              isSystem: true
            };
            broadcastToRoom(meetingId, {
              type: 'chat_message',
              meetingId,
              senderId: 'system',
              payload: sysMsg
            });
          }

          // If no more participants, clear out the entire room state
          if (room.participants.size === 0) {
            console.log(`No more participants in room ${meetingId}. Dismantling room.`);
            activeRooms.delete(meetingId);
          }
        }
      }
    });
  });

  // Helper: Broadcast event to all sockets connected to a room
  function broadcastToRoom(meetingId: string, event: any, skipSenderId?: string) {
    const rawData = JSON.stringify(event);
    socketMetadata.forEach((meta, socket) => {
      if (meta.meetingId === meetingId && meta.senderId !== skipSenderId) {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(rawData);
        }
      }
    });
  }

  // ==========================================
  // Vite Integration (Development vs Production)
  // ==========================================
  if (process.env.NODE_ENV !== 'production') {
    // Development Mode
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
    console.log('Vite development middleware mounted successfully');
  } else {
    // Production Mode
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    console.log('Production static asset server mounted');
  }

  // Start listening
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server successfully booted and listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server boot failure:', err);
});

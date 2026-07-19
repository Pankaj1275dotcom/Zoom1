/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Mic, 
  MicOff, 
  Video as VideoIcon, 
  VideoOff, 
  Users, 
  MessageSquare, 
  Monitor, 
  PenTool, 
  LogOut, 
  Hand, 
  Volume2, 
  VolumeX, 
  Shield, 
  MoreHorizontal, 
  Send, 
  X, 
  Award,
  Crown,
  ChevronRight,
  Smile,
  Grid,
  Sparkles,
  ArrowUpRight
} from 'lucide-react';
import { Participant, Message, WhiteboardStroke, SocketEvent } from '../types.js';
import WhiteboardPanel from './WhiteboardPanel.tsx';

interface MeetingRoomProps {
  meetingId: string;
  meetingTitle: string;
  displayName: string;
  initialAudioMuted: boolean;
  initialVideoMuted: boolean;
  onLeave: () => void;
}

export default function MeetingRoom({
  meetingId,
  meetingTitle,
  displayName,
  initialAudioMuted,
  initialVideoMuted,
  onLeave
}: MeetingRoomProps) {
  // Websocket connection
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [senderId] = useState(() => `user-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`);
  
  // State from server
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [whiteboardStrokes, setWhiteboardStrokes] = useState<WhiteboardStroke[]>([]);
  const [screenSharingId, setScreenSharingId] = useState<string | null>(null);

  // UI state
  const [audioMuted, setAudioMuted] = useState(initialAudioMuted);
  const [videoMuted, setVideoMuted] = useState(initialVideoMuted);
  const [handRaised, setHandRaised] = useState(false);
  const [showParticipantsList, setShowParticipantsList] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showWhiteboard, setShowWhiteboard] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [viewMode, setViewMode] = useState<'grid' | 'speaker'>('grid'); // gallery vs active speaker
  const [isCopied, setIsCopied] = useState(false);
  const [meetingDuration, setMeetingDuration] = useState(0);

  // Webcam stream
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  
  // Chat scroll anchor
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  // Time tracker
  useEffect(() => {
    const timer = setInterval(() => {
      setMeetingDuration(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Format meeting duration
  const formatDuration = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs > 0 ? `${hrs}:` : ''}${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // WebRTC Webcam initialization
  useEffect(() => {
    if (!videoMuted) {
      navigator.mediaDevices.getUserMedia({ video: true, audio: true })
        .then(stream => {
          setLocalStream(stream);
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
        })
        .catch(err => {
          console.warn("webcam access blocked or unavailable, enabling mock avatar visualizer:", err);
          setLocalStream(null);
        });
    } else {
      if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        setLocalStream(null);
      }
    }

    return () => {
      if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [videoMuted]);

  // WebSocket connection & handling
  useEffect(() => {
    // Determine the WS protocol (ws:// or wss://) based on window.location
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}`;

    console.log(`Establishing real-time signaling WebSocket on ${wsUrl}`);
    const socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      console.log('WebSocket Connection Opened!');
      setWs(socket);

      // Join the meeting room instantly
      const joinEvent: SocketEvent = {
        type: 'join',
        meetingId,
        senderId,
        payload: {
          displayName,
          audioMuted,
          videoMuted
        }
      };
      socket.send(JSON.stringify(joinEvent));
    };

    socket.onmessage = (event) => {
      try {
        const socketEvent: SocketEvent = JSON.parse(event.data);
        const { type, payload } = socketEvent;

        switch (type) {
          case 'participant_list': {
            setParticipants(payload.participants);
            setWhiteboardStrokes(payload.whiteboardStrokes);
            setScreenSharingId(payload.screenSharingId);
            break;
          }

          case 'participant_joined': {
            setParticipants(prev => {
              // Ensure no duplicates
              if (prev.some(p => p.id === payload.id)) return prev;
              return [...prev, payload];
            });
            break;
          }

          case 'participant_left': {
            setParticipants(prev => prev.filter(p => p.id !== payload.id));
            break;
          }

          case 'participant_update': {
            setParticipants(prev => prev.map(p => p.id === payload.id ? payload : p));
            break;
          }

          case 'chat_message': {
            setMessages(prev => [...prev, payload]);
            // Increment unread chat counter if chat drawer is closed
            if (!showChat) {
              setUnreadCount(c => c + 1);
            }
            break;
          }

          case 'whiteboard_stroke': {
            setWhiteboardStrokes(prev => [...prev, payload]);
            break;
          }

          case 'whiteboard_clear': {
            setWhiteboardStrokes([]);
            break;
          }

          case 'mute_all': {
            // Mute local mic if received
            setAudioMuted(true);
            break;
          }

          case 'kick': {
            if (payload.targetId === senderId) {
              alert('You have been removed from the meeting by the host.');
              onLeave();
            }
            break;
          }

          case 'screen_share_toggle': {
            setScreenSharingId(payload.screenSharingId);
            break;
          }
        }
      } catch (err) {
        console.error('Error parsing WebSocket server broadcast:', err);
      }
    };

    socket.onclose = () => {
      console.log('WebSocket signaling disconnected.');
      setWs(null);
    };

    socket.onerror = (err) => {
      console.error('WebSocket encountered error:', err);
    };

    return () => {
      socket.close();
    };
  }, [meetingId]);

  // Sync state mutations to WebSocket server
  const sendUpdate = (updates: Partial<Participant>) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'participant_update',
        meetingId,
        senderId,
        payload: updates
      }));
    }
  };

  const handleMuteToggle = () => {
    const newState = !audioMuted;
    setAudioMuted(newState);
    sendUpdate({ audioMuted: newState });
  };

  const handleVideoToggle = () => {
    const newState = !videoMuted;
    setVideoMuted(newState);
    sendUpdate({ videoMuted: newState });
  };

  const handleHandToggle = () => {
    const newState = !handRaised;
    setHandRaised(newState);
    sendUpdate({ handRaised: newState });
  };

  const handleScreenShareToggle = () => {
    const isNowSharing = screenSharingId !== senderId;
    
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'screen_share_toggle',
        meetingId,
        senderId,
        payload: { isSharing: isNowSharing }
      }));
    }
  };

  // Chat message send
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'chat_message',
        meetingId,
        senderId,
        payload: {
          senderName: displayName,
          text: chatInput.trim()
        }
      }));
      setChatInput('');
    }
  };

  // Host operations
  const isLocalHost = participants.find(p => p.id === senderId)?.isHost || false;

  const handleMuteAll = () => {
    if (isLocalHost && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'host_control',
        meetingId,
        senderId,
        payload: { action: 'mute_all' }
      }));
    }
  };

  const handleKickParticipant = (targetId: string) => {
    if (isLocalHost && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'host_control',
        meetingId,
        senderId,
        payload: { action: 'kick', targetId }
      }));
    }
  };

  // Whiteboard drawings integration
  const handleAddStroke = (stroke: WhiteboardStroke) => {
    setWhiteboardStrokes(prev => [...prev, stroke]);
  };

  const handleClearStrokes = () => {
    setWhiteboardStrokes([]);
  };

  // Copy link helper
  const handleCopyInviteLink = () => {
    const origin = window.location.origin;
    const link = `${origin}/?join=${meetingId}`;
    navigator.clipboard.writeText(link).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(null as any), 2000);
    });
  };

  // Auto-scroll chat to bottom
  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, showChat]);

  // Open chat -> reset unread badges
  useEffect(() => {
    if (showChat) {
      setUnreadCount(0);
    }
  }, [showChat]);

  // Derive active speakers / featured user
  const activeSpeaker = participants.find(p => p.speaking) || participants.find(p => !p.audioMuted && p.id !== senderId) || participants[0];

  return (
    <div className="h-screen bg-[#121212] text-white flex flex-col overflow-hidden relative font-sans">
      
      {/* Top Floating Room Bar */}
      <header className="px-6 py-4 bg-black/45 backdrop-blur-md border-b border-white/5 flex items-center justify-between z-10 shrink-0">
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1.5 bg-green-500/10 text-green-400 px-2.5 py-1 rounded-full border border-green-500/15 text-[10px] font-bold tracking-wider uppercase">
            <Shield className="w-3.5 h-3.5 fill-green-400/10" />
            <span>Encrypted</span>
          </div>
          <h2 className="text-sm font-bold text-gray-200 line-clamp-1">{meetingTitle}</h2>
          <span className="text-xs text-gray-500 font-bold hidden sm:inline">|</span>
          <span className="text-xs text-gray-400 font-mono tracking-wider hidden sm:inline">Meeting ID: {meetingId}</span>
        </div>

        <div className="flex items-center space-x-3.5">
          {/* Active Duration Timer */}
          <span className="bg-white/10 px-3 py-1 rounded-md text-xs font-mono font-bold tracking-wider text-indigo-200">
            {formatDuration(meetingDuration)}
          </span>
          
          <button 
            onClick={handleCopyInviteLink}
            className="text-xs bg-[#0B5CFF] hover:bg-[#004BE5] text-white px-3 py-1.5 rounded-lg font-bold transition flex items-center space-x-1"
          >
            <span>{isCopied ? 'Copied!' : 'Copy Link'}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Room Body */}
      <div className="flex-1 flex overflow-hidden relative">
        
        {/* Core Screen Space (Video Grid or Featured Presentation/Whiteboard) */}
        <div className="flex-1 flex flex-col p-4 relative overflow-hidden bg-gradient-to-b from-[#141414] to-[#0A0A0A]">
          
          {/* Dynamic Whiteboard Share Area */}
          {showWhiteboard ? (
            <div className="flex-1 flex flex-col md:flex-row gap-4 min-h-0">
              
              {/* Featured Whiteboard */}
              <div className="flex-1 h-full min-w-0">
                <WhiteboardPanel
                  meetingId={meetingId}
                  senderId={senderId}
                  ws={ws}
                  strokes={whiteboardStrokes}
                  onAddStroke={handleAddStroke}
                  onClearStrokes={handleClearStrokes}
                  isHost={isLocalHost}
                />
              </div>

              {/* Tucked side video strip of meeting attendees */}
              <div className="flex md:flex-col gap-3 overflow-x-auto md:overflow-y-auto max-h-36 md:max-h-none md:w-56 shrink-0 pb-1 scrollbar-thin">
                {participants.map(p => {
                  const isLocal = p.id === senderId;
                  const isUserSpeaking = isLocal ? !audioMuted : p.speaking;
                  const isUserVideoMuted = isLocal ? videoMuted : p.videoMuted;

                  return (
                    <div 
                      key={p.id} 
                      className={`relative aspect-video rounded-xl overflow-hidden bg-black border-2 shrink-0 ${isLocal ? 'w-40 md:w-full' : 'w-40 md:w-full'} ${isUserSpeaking ? 'border-green-500 shadow-[0_0_12px_rgba(34,197,94,0.4)]' : 'border-white/10'}`}
                    >
                      {isUserVideoMuted ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900">
                          <div className={`w-8 h-8 rounded-full text-xs font-extrabold flex items-center justify-center text-white border border-white/10`} style={{ backgroundColor: `hsl(${p.avatarSeed * 3.6}, 70%, 45%)` }}>
                            {p.displayName.substring(0, 2).toUpperCase()}
                          </div>
                        </div>
                      ) : (
                        isLocal && localStream ? (
                          <video 
                            ref={localVideoRef} 
                            autoPlay 
                            muted 
                            playsInline 
                            className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
                          />
                        ) : (
                          // Render animated visual loop for mock camera
                          <div className="absolute inset-0 bg-slate-950 flex items-center justify-center overflow-hidden">
                            <div className="absolute inset-0 bg-radial from-transparent to-black/75"></div>
                            {/* Animated glowing backdrop matching avatar color */}
                            <div 
                              className="absolute w-20 h-20 rounded-full opacity-10 filter blur-xl animate-pulse" 
                              style={{ backgroundColor: `hsl(${p.avatarSeed * 3.6}, 80%, 60%)` }}
                            />
                            <div className="relative flex flex-col items-center">
                              <div className="w-9 h-9 rounded-full text-xs font-black flex items-center justify-center text-white relative z-10 border border-white/20 shadow-md" style={{ backgroundColor: `hsl(${p.avatarSeed * 3.6}, 70%, 45%)` }}>
                                {p.displayName.substring(0,2).toUpperCase()}
                              </div>
                              {/* Audio wave lines animating when speaking */}
                              {isUserSpeaking && (
                                <div className="flex space-x-1 mt-2">
                                  {[1, 2, 3, 2, 1].map((h, i) => (
                                    <div 
                                      key={i} 
                                      className="w-0.5 bg-green-500 rounded-full animate-bounce" 
                                      style={{ height: `${h * 4}px`, animationDelay: `${i * 0.1}s` }}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      )}

                      {/* Small Bottom Name Tag Overlay */}
                      <div className="absolute bottom-1.5 left-1.5 right-1.5 bg-black/60 px-1.5 py-0.5 rounded-md text-[9px] font-bold text-gray-200 backdrop-blur-md flex items-center justify-between">
                        <span className="truncate">{p.displayName}</span>
                        <span>{p.audioMuted ? <MicOff className="w-2.5 h-2.5 text-red-500" /> : <Mic className="w-2.5 h-2.5 text-green-500" />}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : screenSharingId ? (
            
            // Featured Screen Share Simulator View
            <div className="flex-1 flex flex-col md:flex-row gap-4 min-h-0">
              
              <div className="flex-1 h-full rounded-2xl bg-black border border-white/5 relative flex items-center justify-center overflow-hidden shadow-2xl">
                <div className="absolute inset-0 bg-slate-950 flex items-center justify-center p-4">
                  
                  {/* Futuristic interactive screen-share presentation model */}
                  <div className="text-center space-y-4">
                    <Monitor className="w-16 h-16 text-[#0B5CFF] mx-auto animate-pulse" />
                    <div>
                      <h3 className="text-sm font-extrabold tracking-wide text-gray-200">
                        {participants.find(p => p.id === screenSharingId)?.displayName}'s Screen
                      </h3>
                      <p className="text-[10px] text-gray-400 mt-1 font-semibold flex items-center justify-center gap-1.5">
                        <span className="w-2 h-2 bg-[#0B5CFF] rounded-full inline-block animate-ping"></span>
                        Simulating Presentation Stream: 1080p @ 60 FPS
                      </p>
                    </div>

                    {/* Fun active code presentation mockup */}
                    <div className="w-full max-w-sm bg-slate-900 border border-white/10 rounded-xl p-3 font-mono text-left text-[10px] text-indigo-300 opacity-80 h-32 overflow-hidden shadow-inner">
                      <p className="text-[#FF7420]">import sqlite3, WebSockets from "fullstack-assignment"</p>
                      <p className="text-green-400 mt-1">class ZoomCloneController:</p>
                      <p className="pl-4 text-gray-300">def __init__(self, port=3000):</p>
                      <p className="pl-8 text-sky-400">self.db = sqlite3.connect("zoom.db")</p>
                      <p className="pl-8 text-sky-400">self.ws_server = WebSockets.signaling()</p>
                      <p className="pl-4 text-gray-300">def trigger_seed_mock_users(self):</p>
                      <p className="pl-8 text-[#0B5CFF]">return ["Sanya Malhotra", "Rohan Sharma", "Dr. Andrew Ng"]</p>
                    </div>
                  </div>
                </div>

                <div className="absolute top-4 left-4 bg-[#0B5CFF]/15 border border-[#0B5CFF]/20 text-[#0B5CFF] px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Interactive Slide Simulation</span>
                </div>
              </div>

              {/* Attendees Strip */}
              <div className="flex md:flex-col gap-3 overflow-x-auto md:overflow-y-auto max-h-36 md:max-h-none md:w-56 shrink-0 pb-1">
                {participants.map(p => {
                  const isLocal = p.id === senderId;
                  const isUserSpeaking = isLocal ? !audioMuted : p.speaking;
                  const isUserVideoMuted = isLocal ? videoMuted : p.videoMuted;

                  return (
                    <div 
                      key={p.id} 
                      className={`relative aspect-video rounded-xl overflow-hidden bg-black border-2 shrink-0 ${isUserSpeaking ? 'border-green-500' : 'border-white/10'}`}
                    >
                      {isUserVideoMuted ? (
                        <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
                          <div className="w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center text-white" style={{ backgroundColor: `hsl(${p.avatarSeed * 3.6}, 70%, 45%)` }}>
                            {p.displayName.substring(0, 2).toUpperCase()}
                          </div>
                        </div>
                      ) : (
                        isLocal && localStream ? (
                          <video 
                            ref={localVideoRef} 
                            autoPlay 
                            muted 
                            playsInline 
                            className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
                          />
                        ) : (
                          <div className="absolute inset-0 bg-slate-950 flex items-center justify-center">
                            <div className="w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center text-white" style={{ backgroundColor: `hsl(${p.avatarSeed * 3.6}, 70%, 45%)` }}>
                              {p.displayName.substring(0,2).toUpperCase()}
                            </div>
                          </div>
                        )
                      )}
                      <div className="absolute bottom-1 left-1 bg-black/60 px-1 py-0.5 rounded-sm text-[8px] font-bold text-gray-200">
                        {p.displayName}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            
            // Default Video Gallery / Active Speaker Grid View
            <div className={`flex-1 grid gap-4 items-center justify-center ${participants.length <= 1 ? 'grid-cols-1 max-w-xl mx-auto w-full' : participants.length === 2 ? 'grid-cols-1 md:grid-cols-2' : participants.length <= 4 ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-3'}`}>
              
              {participants.map(p => {
                const isLocal = p.id === senderId;
                const isUserSpeaking = isLocal ? !audioMuted : p.speaking;
                const isUserVideoMuted = isLocal ? videoMuted : p.videoMuted;

                return (
                  <div 
                    key={p.id} 
                    className={`relative w-full h-full aspect-video rounded-2xl overflow-hidden bg-[#1E1F22] border-2 transition duration-300 flex items-center justify-center shadow-xl ${isUserSpeaking ? 'border-green-500 scale-[1.01] shadow-[0_0_20px_rgba(34,197,94,0.35)]' : 'border-white/5'}`}
                  >
                    {/* Render active Webcam video if not muted and stream is available */}
                    {!isUserVideoMuted && isLocal && localStream ? (
                      <video 
                        ref={localVideoRef} 
                        autoPlay 
                        muted 
                        playsInline 
                        className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
                      />
                    ) : !isUserVideoMuted ? (
                      
                      // Render animated interactive canvas or visual elements for simulated video
                      <div className="absolute inset-0 bg-radial from-[#1A2639] to-black flex flex-col items-center justify-center">
                        <div className="absolute inset-0 bg-radial from-transparent to-black/60"></div>
                        <div 
                          className="absolute w-44 h-44 rounded-full opacity-10 filter blur-2xl animate-pulse" 
                          style={{ backgroundColor: `hsl(${p.avatarSeed * 3.6}, 80%, 55%)` }}
                        />
                        <div className="relative flex flex-col items-center">
                          <div 
                            className="w-16 h-16 rounded-full text-lg font-black flex items-center justify-center text-white border-2 border-white/20 shadow-xl transition transform hover:scale-105" 
                            style={{ backgroundColor: `hsl(${p.avatarSeed * 3.6}, 70%, 45%)` }}
                          >
                            {p.displayName.substring(0, 2).toUpperCase()}
                          </div>
                          
                          {/* Pulsating speaker graphic */}
                          {isUserSpeaking && (
                            <div className="mt-3.5 flex space-x-1.5">
                              {[1, 2, 3, 2, 1, 2, 1].map((h, i) => (
                                <div 
                                  key={i} 
                                  className="w-1 bg-green-500 rounded-full animate-bounce" 
                                  style={{ height: `${h * 6}px`, animationDelay: `${i * 0.08}s` }}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      
                      // Avatar placeholder when video is completely muted
                      <div className="absolute inset-0 bg-[#161719] flex flex-col items-center justify-center">
                        <div 
                          className="w-16 h-16 rounded-full text-lg font-black flex items-center justify-center text-white border border-white/10" 
                          style={{ backgroundColor: `hsl(${p.avatarSeed * 3.6}, 55%, 35%)` }}
                        >
                          {p.displayName.substring(0, 2).toUpperCase()}
                        </div>
                        <span className="text-[10px] font-bold text-gray-500 mt-2 uppercase tracking-wider">Video Paused</span>
                      </div>
                    )}

                    {/* Name tag overlays */}
                    <div className="absolute bottom-3 left-3 bg-black/65 px-3 py-1 rounded-lg text-xs font-bold text-gray-100 backdrop-blur-md flex items-center gap-2">
                      <span className="truncate max-w-[130px] sm:max-w-[180px]">{p.displayName} {isLocal && '(You)'}</span>
                      
                      {p.isHost && (
                        <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[8px] px-1 rounded-sm uppercase flex items-center gap-0.5 font-extrabold">
                          <Crown className="w-2.5 h-2.5" />
                          Host
                        </span>
                      )}

                      {p.handRaised && (
                        <Hand className="w-3.5 h-3.5 text-yellow-500 animate-bounce" />
                      )}
                    </div>

                    {/* Microphone status overlay */}
                    <div className="absolute top-3 right-3 bg-black/50 p-1.5 rounded-lg backdrop-blur-xs">
                      {p.audioMuted ? (
                        <MicOff className="w-3.5 h-3.5 text-red-500" />
                      ) : (
                        <Mic className="w-3.5 h-3.5 text-green-500" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Side Drawer: Collapsible Panels */}
        {(showParticipantsList || showChat) && (
          <aside className="w-80 border-l border-white/10 bg-[#1A1A1A] flex flex-col z-20 shrink-0 h-full">
            
            {/* Tab selection */}
            <div className="flex border-b border-white/5">
              <button
                onClick={() => { setShowParticipantsList(true); setShowChat(false); }}
                className={`flex-1 py-3.5 text-xs font-bold border-b-2 transition ${showParticipantsList ? 'text-[#0B5CFF] border-[#0B5CFF]' : 'text-gray-400 border-transparent hover:text-white'}`}
              >
                Participants ({participants.length})
              </button>
              <button
                onClick={() => { setShowChat(true); setShowParticipantsList(false); }}
                className={`flex-1 py-3.5 text-xs font-bold border-b-2 transition relative ${showChat ? 'text-[#0B5CFF] border-[#0B5CFF]' : 'text-gray-400 border-transparent hover:text-white'}`}
              >
                Chat
                {unreadCount > 0 && (
                  <span className="absolute top-2 right-6 bg-red-500 text-white rounded-full text-[9px] font-extrabold px-1.5 py-0.5">
                    {unreadCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => { setShowParticipantsList(false); setShowChat(false); }}
                className="p-3 text-gray-500 hover:text-white border-b-2 border-transparent"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Participants Section */}
            {showParticipantsList && (
              <div className="flex-1 flex flex-col overflow-hidden">
                <div className="p-3 bg-black/15 flex items-center justify-between border-b border-white/5">
                  <span className="text-[10px] font-extrabold text-gray-400 uppercase tracking-widest">Active Attendees</span>
                  {isLocalHost && (
                    <button
                      onClick={handleMuteAll}
                      className="text-[10px] font-bold text-red-400 hover:text-red-300 border border-red-500/20 px-2 py-0.5 bg-red-500/5 rounded-md hover:bg-red-500/10 transition"
                    >
                      Mute All
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-1 select-none">
                  {participants.map(p => {
                    const isLocal = p.id === senderId;
                    return (
                      <div key={p.id} className="flex items-center justify-between p-2 hover:bg-white/5 rounded-xl transition">
                        <div className="flex items-center space-x-2.5 min-w-0">
                          <div className="w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center text-white shrink-0 border border-white/10" style={{ backgroundColor: `hsl(${p.avatarSeed * 3.6}, 70%, 45%)` }}>
                            {p.displayName.substring(0,2).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex flex-col">
                            <span className="text-xs font-bold truncate pr-2">{p.displayName} {isLocal && '(Me)'}</span>
                            <span className="text-[8px] text-gray-400 font-semibold uppercase tracking-wider mt-0.5">
                              {p.isHost ? 'Host' : 'Participant'}
                            </span>
                          </div>
                        </div>

                        {/* Participant micro-state indicators */}
                        <div className="flex items-center space-x-2 shrink-0">
                          {p.handRaised && <Hand className="w-3.5 h-3.5 text-yellow-500 animate-pulse" />}
                          {p.audioMuted ? <MicOff className="w-3.5 h-3.5 text-red-500" /> : <Mic className="w-3.5 h-3.5 text-green-500" />}
                          
                          {/* Host actions trigger */}
                          {isLocalHost && !isLocal && (
                            <button
                              onClick={() => handleKickParticipant(p.id)}
                              className="p-1 text-gray-500 hover:text-red-500 hover:bg-red-500/10 rounded-md transition"
                              title="Remove Participant"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Chat Messages Section */}
            {showChat && (
              <div className="flex-1 flex flex-col overflow-hidden bg-[#1E1F22]">
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center text-gray-500 h-full text-center">
                      <MessageSquare className="w-8 h-8 mb-2 opacity-35" />
                      <p className="text-xs font-bold">Meeting Chat Logs</p>
                      <p className="text-[10px] mt-1">Send a message to sync with everyone in this room.</p>
                    </div>
                  ) : (
                    messages.map((m, idx) => {
                      const isSystem = m.isSystem;
                      const isLocalSender = m.senderId === senderId;
                      
                      if (isSystem) {
                        return (
                          <div key={m.id || idx} className="text-center p-1 bg-white/5 border border-white/5 text-[9px] font-bold tracking-wide rounded-md text-slate-400 max-w-[240px] mx-auto uppercase">
                            {m.text}
                          </div>
                        );
                      }

                      return (
                        <div key={m.id || idx} className={`flex flex-col ${isLocalSender ? 'items-end' : 'items-start'}`}>
                          <span className="text-[9px] font-bold text-gray-400 mb-0.5">{m.senderName}</span>
                          <div className={`px-3 py-2 rounded-2xl text-xs max-w-[210px] break-words ${isLocalSender ? 'bg-[#0B5CFF] text-white rounded-tr-none' : 'bg-white/10 text-gray-200 rounded-tl-none'}`}>
                            {m.text}
                          </div>
                          <span className="text-[8px] font-semibold text-gray-500 mt-0.5">{new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatBottomRef} />
                </div>

                {/* Input form */}
                <form onSubmit={handleSendMessage} className="p-3 bg-[#1A1A1A] border-t border-white/5 flex gap-2">
                  <input
                    type="text"
                    placeholder="Type message..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    className="flex-1 bg-white/5 hover:bg-white/10 border border-white/5 focus:border-[#0B5CFF] focus:outline-none focus:ring-1 focus:ring-[#0B5CFF] rounded-full px-3.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="submit"
                    className="p-1.5 bg-[#0B5CFF] hover:bg-[#004BE5] text-white rounded-full transition shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Immersive bottom control bar (Replicating exact Zoom action strip) */}
      <footer className="px-6 py-4 bg-[#141414] border-t border-white/5 flex flex-wrap items-center justify-between gap-4 z-10 shrink-0">
        
        {/* Left Side: Mute and Camera Controls */}
        <div className="flex items-center space-x-3">
          
          {/* Mute Button */}
          <div className="flex flex-col items-center">
            <button
              onClick={handleMuteToggle}
              className={`p-3 rounded-xl transition ${audioMuted ? 'bg-red-500/20 text-red-500 hover:bg-red-500/30' : 'bg-white/10 text-white hover:bg-white/15'}`}
              title={audioMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {audioMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <span className="text-[9px] font-bold text-gray-400 mt-1 uppercase tracking-wider">{audioMuted ? 'Muted' : 'Mute'}</span>
          </div>

          {/* Video Toggle */}
          <div className="flex flex-col items-center">
            <button
              onClick={handleVideoToggle}
              className={`p-3 rounded-xl transition ${videoMuted ? 'bg-red-500/20 text-red-500 hover:bg-red-500/30' : 'bg-white/10 text-white hover:bg-white/15'}`}
              title={videoMuted ? 'Start webcam' : 'Stop webcam'}
            >
              {videoMuted ? <VideoOff className="w-5 h-5" /> : <VideoIcon className="w-5 h-5" />}
            </button>
            <span className="text-[9px] font-bold text-gray-400 mt-1 uppercase tracking-wider">{videoMuted ? 'Start Video' : 'Stop Video'}</span>
          </div>

        </div>

        {/* Center: Meeting actions */}
        <div className="flex items-center space-x-4">
          
          {/* Hand Raise */}
          <button
            onClick={handleHandToggle}
            className={`flex flex-col items-center p-2 rounded-lg transition ${handRaised ? 'bg-yellow-500/10 text-yellow-500' : 'text-gray-400 hover:text-white'}`}
          >
            <Hand className="w-5 h-5" />
            <span className="text-[9px] font-bold mt-1 uppercase tracking-wider">{handRaised ? 'Raised' : 'Raise Hand'}</span>
          </button>

          {/* Participants panel toggle */}
          <button
            onClick={() => { setShowParticipantsList(!showParticipantsList); setShowChat(false); }}
            className={`flex flex-col items-center p-2 rounded-lg transition ${showParticipantsList ? 'text-[#0B5CFF]' : 'text-gray-400 hover:text-white'}`}
          >
            <div className="relative">
              <Users className="w-5 h-5" />
              <span className="absolute -top-1 -right-1 bg-[#0B5CFF] text-white rounded-full text-[8px] font-extrabold h-4 px-1 flex items-center justify-center">
                {participants.length}
              </span>
            </div>
            <span className="text-[9px] font-bold mt-1 uppercase tracking-wider">Participants</span>
          </button>

          {/* Chat Panel Toggle */}
          <button
            onClick={() => { setShowChat(!showChat); setShowParticipantsList(false); }}
            className={`flex flex-col items-center p-2 rounded-lg transition ${showChat ? 'text-[#0B5CFF]' : 'text-gray-400 hover:text-white'}`}
          >
            <div className="relative">
              <MessageSquare className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full text-[8px] font-extrabold h-4 px-1 flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </div>
            <span className="text-[9px] font-bold mt-1 uppercase tracking-wider">Chat</span>
          </button>

          {/* Screen Share simulator toggle */}
          <button
            onClick={handleScreenShareToggle}
            className={`flex flex-col items-center p-2 rounded-lg transition ${screenSharingId === senderId ? 'text-green-400' : 'text-gray-400 hover:text-white'}`}
          >
            <Monitor className="w-5 h-5" />
            <span className="text-[9px] font-bold mt-1 uppercase tracking-wider">{screenSharingId === senderId ? 'Sharing' : 'Share Screen'}</span>
          </button>

          {/* Whiteboard Toggle */}
          <button
            onClick={() => { setShowWhiteboard(!showWhiteboard); if(!showWhiteboard) { setShowParticipantsList(false); setShowChat(false); } }}
            className={`flex flex-col items-center p-2 rounded-lg transition ${showWhiteboard ? 'text-[#0B5CFF]' : 'text-gray-400 hover:text-white'}`}
          >
            <PenTool className="w-5 h-5" />
            <span className="text-[9px] font-bold mt-1 uppercase tracking-wider">Whiteboard</span>
          </button>

        </div>

        {/* Right Side: Red Leave / End controls */}
        <div className="flex items-center">
          <button
            onClick={onLeave}
            className="bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl transition shadow-md flex items-center space-x-1.5"
          >
            <LogOut className="w-4 h-4" />
            <span>{isLocalHost ? 'End for All' : 'Leave Call'}</span>
          </button>
        </div>

      </footer>
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Meeting {
  meetingId: string;
  title: string;
  description: string;
  scheduledTime: string | null; // null for instant meetings
  durationMinutes: number;
  createdAt: string;
  isInstant: boolean;
}

export interface Participant {
  id: string; // socket ID or generated client ID
  displayName: string;
  isHost: boolean;
  audioMuted: boolean;
  videoMuted: boolean;
  handRaised: boolean;
  isScreenSharing: boolean;
  joinedAt: string;
  avatarSeed: number; // For selecting a unique mock avatar color or visual
  avatarUrl?: string;
  isMock?: boolean; // True if this is a simulated participant
  speaking?: boolean; // Visual indicator of speaking state
}

export interface Message {
  id: string;
  meetingId: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  isSystem?: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface WhiteboardStroke {
  id: string;
  points: Point[];
  color: string;
  width: number;
  isEraser?: boolean;
}

// WebSocket message interface
export interface SocketEvent {
  type:
    | 'join'
    | 'participant_list'
    | 'participant_joined'
    | 'participant_left'
    | 'participant_update'
    | 'chat_message'
    | 'whiteboard_stroke'
    | 'whiteboard_clear'
    | 'host_control'
    | 'kick'
    | 'mute_all'
    | 'screen_share_toggle';
  meetingId: string;
  senderId: string;
  payload: any;
}

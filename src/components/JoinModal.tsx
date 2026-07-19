/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { X, Keyboard, User, Video, Mic, ShieldAlert, ArrowRight } from 'lucide-react';
import { Meeting } from '../types.js';

interface JoinModalProps {
  isOpen: boolean;
  prefilledMeetingId?: string;
  onClose: () => void;
  onJoinSuccess: (meeting: Meeting, displayName: string, config: { audioMuted: boolean; videoMuted: boolean }) => void;
}

export default function JoinModal({ isOpen, prefilledMeetingId, onClose, onJoinSuccess }: JoinModalProps) {
  const [meetingIdInput, setMeetingIdInput] = useState('');
  const [displayName, setDisplayName] = useState('SDE Candidate');
  const [audioMuted, setAudioMuted] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (prefilledMeetingId) {
      setMeetingIdInput(prefilledMeetingId);
    } else {
      setMeetingIdInput('');
    }
    setError('');
  }, [prefilledMeetingId, isOpen]);

  if (!isOpen) return null;

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Sanitize meeting ID: remove letters and hyphens for search query matching if they enter characters
    const cleanId = meetingIdInput.trim();
    if (!cleanId) {
      setError('Meeting ID is required');
      return;
    }

    if (!displayName.trim()) {
      setError('Please enter a display name');
      return;
    }

    setLoading(true);

    try {
      // Validate meeting exists in our SQLite database
      const response = await fetch(`/api/meetings/${cleanId}`);
      if (!response.ok) {
        throw new Error('Invalid Meeting ID. The requested meeting does not exist in the database.');
      }

      const meeting: Meeting = await response.json();
      
      // Successfully validated! Route to meeting room
      onJoinSuccess(meeting, displayName.trim(), { audioMuted, videoMuted });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to validate meeting. Please double check the ID.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden border border-gray-100 flex flex-col">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-[#F4F5F7]">
          <h2 className="text-lg font-semibold text-gray-800">Join a Meeting</h2>
          <button 
            onClick={onClose}
            className="p-1 rounded-full hover:bg-gray-200 transition text-gray-500 hover:text-gray-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleJoin} className="p-6 space-y-5">
          {error && (
            <div className="p-3 bg-amber-50 text-amber-800 rounded-lg text-sm font-medium border border-amber-200 flex gap-2 items-start">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Meeting ID */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">Meeting ID or Invite Link</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Keyboard className="h-5 w-5 text-gray-400" />
              </span>
              <input
                type="text"
                placeholder="e.g. 984-210-5321"
                value={meetingIdInput}
                onChange={(e) => setMeetingIdInput(e.target.value)}
                className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B5CFF]/30 focus:border-[#0B5CFF] text-sm text-gray-800 font-medium"
                required
                disabled={!!prefilledMeetingId}
              />
            </div>
          </div>

          {/* Display Name */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">Your Name</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <User className="h-5 w-5 text-gray-400" />
              </span>
              <input
                type="text"
                placeholder="Enter display name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B5CFF]/30 focus:border-[#0B5CFF] text-sm text-gray-800 font-semibold"
                maxLength={40}
                required
              />
            </div>
          </div>

          {/* Device Pre-configurations */}
          <div className="border-t border-gray-100 pt-4 space-y-3">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">Pre-joining Options</label>
            
            <div className="flex items-center justify-between p-2 hover:bg-gray-50 rounded-lg transition">
              <div className="flex items-center space-x-2.5">
                <Mic className={`w-4 h-4 ${audioMuted ? 'text-red-500' : 'text-[#0B5CFF]'}`} />
                <span className="text-sm text-gray-700 font-medium">Mute my microphone</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={audioMuted} 
                  onChange={(e) => setAudioMuted(e.target.checked)}
                  className="sr-only peer" 
                />
                <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#0B5CFF]"></div>
              </label>
            </div>

            <div className="flex items-center justify-between p-2 hover:bg-gray-50 rounded-lg transition">
              <div className="flex items-center space-x-2.5">
                <Video className={`w-4 h-4 ${videoMuted ? 'text-red-500' : 'text-[#0B5CFF]'}`} />
                <span className="text-sm text-gray-700 font-medium">Turn off my video</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={videoMuted} 
                  onChange={(e) => setVideoMuted(e.target.checked)}
                  className="sr-only peer" 
                />
                <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#0B5CFF]"></div>
              </label>
            </div>
          </div>

          {/* Join button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-2.5 px-4 bg-[#0B5CFF] hover:bg-[#004BE5] text-white rounded-lg font-semibold text-sm shadow-sm transition flex items-center justify-center space-x-1.5"
          >
            {loading ? (
              <span className="flex items-center space-x-1">
                <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <span>Validating...</span>
              </span>
            ) : (
              <>
                <span>Join Meeting</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

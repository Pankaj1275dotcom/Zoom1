/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import Dashboard from './components/Dashboard.tsx';
import MeetingRoom from './components/MeetingRoom.tsx';
import ScheduleModal from './components/ScheduleModal.tsx';
import JoinModal from './components/JoinModal.tsx';
import { Meeting } from './types.js';

export default function App() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [activeMeeting, setActiveMeeting] = useState<Meeting | null>(null);
  
  // Modals state
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [prefilledJoinId, setPrefilledJoinId] = useState<string | undefined>(undefined);

  // User pre-join preferences
  const [userDisplayName, setUserDisplayName] = useState('SDE Candidate');
  const [audioMutedPref, setAudioMutedPref] = useState(false);
  const [videoMutedPref, setVideoMutedPref] = useState(false);

  // Fetch all meetings from SQLite on mount
  useEffect(() => {
    fetchMeetings();

    // Check if user loaded the page via a shareable invite link (e.g. ?join=123-456-789)
    const params = new URLSearchParams(window.location.search);
    const joinId = params.get('join');
    if (joinId) {
      setPrefilledJoinId(joinId);
      setIsJoinOpen(true);
    }
  }, []);

  const fetchMeetings = async () => {
    try {
      const response = await fetch('/api/meetings');
      if (response.ok) {
        const data = await response.json();
        setMeetings(data);
      }
    } catch (err) {
      console.error('Failed to load meetings list:', err);
    }
  };

  // Handles New Meeting (Instant)
  const handleNewMeeting = async (isScreenShare = false) => {
    // Generate a unique 10-digit Zoom Meeting ID (Format: 123-456-7890)
    const part1 = Math.floor(100 + Math.random() * 900);
    const part2 = Math.floor(100 + Math.random() * 900);
    const part3 = Math.floor(1000 + Math.random() * 9000);
    const meetingId = `${part1}-${part2}-${part3}`;

    const title = isScreenShare ? 'Screen Share Instant Session' : 'Instant Zoom Meeting';
    const description = 'Quick instant meeting generated from dashboard.';

    try {
      const response = await fetch('/api/meetings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meetingId,
          title,
          description,
          isInstant: true,
          durationMinutes: 40
        })
      });

      if (!response.ok) {
        throw new Error('Failed to create instant meeting');
      }

      const createdMeeting: Meeting = await response.json();
      
      // Update local listing
      setMeetings(prev => [createdMeeting, ...prev]);

      // Join the meeting instantly as host
      setUserDisplayName('Host Candidate');
      setAudioMutedPref(false);
      setVideoMutedPref(false);
      setActiveMeeting(createdMeeting);

      // If screen share button was clicked, we can handle it inside MeetingRoom by pre-sharing,
      // but for simulation, screen share is toggled on inside room.
    } catch (err) {
      console.error(err);
      alert('Failed to boot instant meeting. Please try again.');
    }
  };

  // Handles Join Meeting triggered from dashboard lists or modals
  const handleJoinMeeting = (prefilledId?: string) => {
    if (prefilledId) {
      setPrefilledJoinId(prefilledId);
    } else {
      setPrefilledJoinId(undefined);
    }
    setIsJoinOpen(true);
  };

  // Handles join validation success from JoinModal
  const handleJoinSuccess = (
    meeting: Meeting, 
    displayName: string, 
    config: { audioMuted: boolean; videoMuted: boolean }
  ) => {
    setUserDisplayName(displayName);
    setAudioMutedPref(config.audioMuted);
    setVideoMutedPref(config.videoMuted);
    setActiveMeeting(meeting);

    // Clean query parameters from address bar for a neat URL experience
    if (window.location.search) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  };

  // Handles Schedule Meeting Success
  const handleScheduleSuccess = (newMeeting: Meeting) => {
    setMeetings(prev => [newMeeting, ...prev]);
    fetchMeetings(); // Reload sorted records
  };

  // Delete a scheduled meeting from listing & SQLite database
  const handleDeleteMeeting = async (meetingId: string) => {
    if (!confirm('Are you sure you want to cancel and delete this meeting?')) return;

    try {
      const response = await fetch(`/api/meetings/${meetingId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        setMeetings(prev => prev.filter(m => m.meetingId !== meetingId));
      } else {
        alert('Failed to delete meeting');
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Left Meeting Room -> return to dashboard
  const handleLeaveMeetingRoom = () => {
    setActiveMeeting(null);
    fetchMeetings(); // Refresh list stats
  };

  return (
    <div className="h-full w-full">
      {activeMeeting ? (
        // Active Meeting Room Panel
        <MeetingRoom
          meetingId={activeMeeting.meetingId}
          meetingTitle={activeMeeting.title}
          displayName={userDisplayName}
          initialAudioMuted={audioMutedPref}
          initialVideoMuted={videoMutedPref}
          onLeave={handleLeaveMeetingRoom}
        />
      ) : (
        // Land Dashboard Panel
        <Dashboard
          onNewMeeting={handleNewMeeting}
          onJoinMeeting={handleJoinMeeting}
          onScheduleMeeting={() => setIsScheduleOpen(true)}
          meetings={meetings}
          onDeleteMeeting={handleDeleteMeeting}
        />
      )}

      {/* Modals Containers */}
      <ScheduleModal
        isOpen={isScheduleOpen}
        onClose={() => setIsScheduleOpen(false)}
        onScheduleSuccess={handleScheduleSuccess}
      />

      <JoinModal
        isOpen={isJoinOpen}
        prefilledMeetingId={prefilledJoinId}
        onClose={() => setIsJoinOpen(false)}
        onJoinSuccess={handleJoinSuccess}
      />
    </div>
  );
}

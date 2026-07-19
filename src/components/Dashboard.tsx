/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Video, 
  PlusSquare, 
  Calendar, 
  Monitor, 
  Settings, 
  Clock, 
  Link, 
  Trash2, 
  Search, 
  CheckCircle,
  HelpCircle,
  Bell,
  Sparkles,
  Info
} from 'lucide-react';
import { Meeting } from '../types.js';

interface DashboardProps {
  onNewMeeting: (isScreenShare?: boolean) => void;
  onJoinMeeting: (prefilledId?: string) => void;
  onScheduleMeeting: () => void;
  meetings: Meeting[];
  onDeleteMeeting: (meetingId: string) => void;
}

export default function Dashboard({
  onNewMeeting,
  onJoinMeeting,
  onScheduleMeeting,
  meetings,
  onDeleteMeeting
}: DashboardProps) {
  const [time, setTime] = useState(new Date());
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Tick clock every second
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  };

  const formatDate = (date: Date) => {
    const options: Intl.DateTimeFormatOptions = { 
      weekday: 'long', 
      month: 'long', 
      day: 'numeric', 
      year: 'numeric' 
    };
    return date.toLocaleDateString('en-US', options);
  };

  const handleCopyLink = (meetingId: string) => {
    const origin = window.location.origin;
    const link = `${origin}/?join=${meetingId}`;
    navigator.clipboard.writeText(link).then(() => {
      setCopiedId(meetingId);
      setTimeout(() => setCopiedId(null), 2500);
    });
  };

  // Classify meetings
  const nowISO = new Date().toISOString();
  
  // Filter scheduled future meetings
  const upcomingMeetings = meetings.filter(m => {
    if (!m.scheduledTime) return false;
    return new Date(m.scheduledTime).getTime() >= Date.now() - 40 * 60 * 1000; // meetings that haven't ended yet
  }).filter(m => 
    m.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
    m.meetingId.includes(searchQuery)
  );

  // Filter past or instant meetings
  const recentMeetings = meetings.filter(m => {
    if (!m.scheduledTime) return true; // instant meetings are recent
    return new Date(m.scheduledTime).getTime() < Date.now() - 40 * 60 * 1000; // old meetings
  }).filter(m => 
    m.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
    m.meetingId.includes(searchQuery)
  );

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-gray-800 flex flex-col font-sans">
      
      {/* Zoom Professional Top Navbar */}
      <header className="bg-white border-b border-gray-200/80 px-6 py-3 flex items-center justify-between sticky top-0 z-40 shadow-xs">
        <div className="flex items-center space-x-3 select-none">
          {/* Zoom Vector Logo */}
          <div className="bg-[#0B5CFF] text-white p-1.5 rounded-xl shadow-sm flex items-center justify-center">
            <Video className="w-6 h-6 fill-white stroke-none" />
          </div>
          <div className="flex flex-col">
            <span className="text-lg font-extrabold text-[#0B5CFF] tracking-tight flex items-center gap-1.5 leading-none">
              zoom
            </span>
            <span className="text-[10px] font-bold text-gray-400 tracking-wider uppercase">Meetings</span>
          </div>
        </div>

        {/* Search Bar */}
        <div className="hidden md:flex items-center bg-[#F4F5F7] border border-gray-300 rounded-full px-3.5 py-1.5 w-80 shadow-inner group focus-within:ring-2 focus-within:ring-[#0B5CFF]/30 focus-within:border-[#0B5CFF] transition-all">
          <Search className="w-4 h-4 text-gray-400 mr-2 group-focus-within:text-[#0B5CFF]" />
          <input 
            type="text" 
            placeholder="Search topic or meeting ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-transparent border-none outline-none text-xs w-full text-gray-700 font-medium placeholder-gray-400"
          />
        </div>

        {/* Profile / Actions Area */}
        <div className="flex items-center space-x-4">
          <button className="p-1.5 rounded-full hover:bg-gray-100 transition text-gray-500 hover:text-gray-700 relative" title="Notifications">
            <Bell className="w-4 h-4" />
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-red-500 rounded-full"></span>
          </button>
          <button className="p-1.5 rounded-full hover:bg-gray-100 transition text-gray-500 hover:text-gray-700" title="Help">
            <HelpCircle className="w-4 h-4" />
          </button>
          <button className="p-1.5 rounded-full hover:bg-gray-100 transition text-gray-500 hover:text-gray-700" title="Settings">
            <Settings className="w-4 h-4" />
          </button>
          
          <div className="border-l border-gray-200 h-6"></div>
          
          {/* Default User Persona (A SDE Candidate Profile) */}
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#0B5CFF] to-sky-400 text-white font-extrabold text-xs flex items-center justify-center border-2 border-white shadow-md">
              SC
            </div>
            <div className="hidden lg:flex flex-col items-start leading-tight">
              <span className="text-xs font-bold text-gray-700">SDE Candidate</span>
              <span className="text-[9px] font-semibold text-green-500 uppercase tracking-wider flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full inline-block animate-pulse"></span>
                Online
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Body Grid */}
      <main className="max-w-7xl mx-auto w-full p-6 lg:p-8 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Side: Buttons and Navigation Grid (Cols: 1-7) */}
        <div className="lg:col-span-7 flex flex-col space-y-8">
          
          {/* Intro Card */}
          <div className="bg-gradient-to-r from-[#0B5CFF]/5 to-indigo-500/5 border border-[#0B5CFF]/10 rounded-2xl p-5 flex items-start gap-4 shadow-sm">
            <div className="bg-white p-3 rounded-xl border border-gray-100 shadow-xs">
              <Sparkles className="w-5 h-5 text-[#0B5CFF]" />
            </div>
            <div>
              <h1 className="text-base font-bold text-gray-800">SDE Fullstack Assessment Platform</h1>
              <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                Welcome to your fully functional Zoom Web App Clone. Experience real-time WebSocket syncing, SQLite relational storage, active mock participant speaking triggers, and an interactive drawing whiteboard.
              </p>
            </div>
          </div>

          {/* Core Action Grid (2x2 Buttons exactly like Zoom Client Home) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
            
            {/* New Meeting Button */}
            <div className="flex flex-col items-center space-y-2">
              <button
                onClick={() => onNewMeeting(false)}
                className="w-16 h-16 rounded-2xl bg-[#FF7420] hover:bg-[#E56314] text-white flex items-center justify-center transition duration-200 shadow-md hover:shadow-lg hover:scale-[1.03] active:scale-95"
              >
                <Video className="w-8 h-8 fill-white" />
              </button>
              <span className="text-xs font-bold text-gray-700 text-center">New Meeting</span>
            </div>

            {/* Join Button */}
            <div className="flex flex-col items-center space-y-2">
              <button
                onClick={() => onJoinMeeting()}
                className="w-16 h-16 rounded-2xl bg-[#0B5CFF] hover:bg-[#004BE5] text-white flex items-center justify-center transition duration-200 shadow-md hover:shadow-lg hover:scale-[1.03] active:scale-95"
              >
                <PlusSquare className="w-8 h-8 stroke-[1.5]" />
              </button>
              <span className="text-xs font-bold text-gray-700 text-center">Join</span>
            </div>

            {/* Schedule Button */}
            <div className="flex flex-col items-center space-y-2">
              <button
                onClick={onScheduleMeeting}
                className="w-16 h-16 rounded-2xl bg-[#0B5CFF] hover:bg-[#004BE5] text-white flex items-center justify-center transition duration-200 shadow-md hover:shadow-lg hover:scale-[1.03] active:scale-95"
              >
                <Calendar className="w-8 h-8 stroke-[1.5]" />
              </button>
              <span className="text-xs font-bold text-gray-700 text-center">Schedule</span>
            </div>

            {/* Share Screen Button */}
            <div className="flex flex-col items-center space-y-2">
              <button
                onClick={() => onNewMeeting(true)}
                className="w-16 h-16 rounded-2xl bg-[#0B5CFF] hover:bg-[#004BE5] text-white flex items-center justify-center transition duration-200 shadow-md hover:shadow-lg hover:scale-[1.03] active:scale-95"
              >
                <Monitor className="w-8 h-8 stroke-[1.5]" />
              </button>
              <span className="text-xs font-bold text-gray-700 text-center">Share Screen</span>
            </div>

          </div>

          {/* Search bar on mobile */}
          <div className="block md:hidden">
            <div className="flex items-center bg-white border border-gray-300 rounded-xl px-3.5 py-2.5 shadow-sm">
              <Search className="w-4 h-4 text-gray-400 mr-2" />
              <input 
                type="text" 
                placeholder="Search meeting..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent border-none outline-none text-xs w-full text-gray-700 font-medium"
              />
            </div>
          </div>

          {/* List Section: Tabbed view for Upcoming & Recent */}
          <div className="bg-white rounded-2xl shadow-xs border border-gray-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold uppercase text-gray-400 tracking-wider">Scheduled Meetings</h3>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-[#0B5CFF]/10 text-[#0B5CFF] rounded-full">
                SQLite Synced
              </span>
            </div>

            {upcomingMeetings.length === 0 ? (
              <div className="p-8 text-center flex flex-col items-center justify-center text-gray-400">
                <Calendar className="w-10 h-10 mb-2 stroke-[1.5] opacity-40" />
                <p className="text-xs font-semibold">No scheduled upcoming meetings</p>
                <button 
                  onClick={onScheduleMeeting} 
                  className="text-xs text-[#0B5CFF] font-bold mt-2 hover:underline"
                >
                  Schedule one now
                </button>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {upcomingMeetings.map(m => {
                  const mDate = new Date(m.scheduledTime!);
                  return (
                    <div key={m.meetingId} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-gray-50/70 transition">
                      <div className="space-y-1">
                        <h4 className="text-sm font-bold text-gray-800">{m.title}</h4>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 font-medium">
                          <span className="flex items-center gap-1 text-[#0B5CFF]">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            {mDate.toLocaleDateString()} at {mDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <span>• {m.durationMinutes} mins</span>
                          <span>• ID: {m.meetingId}</span>
                        </div>
                        {m.description && (
                          <p className="text-xs text-gray-400 italic line-clamp-1 mt-0.5">{m.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <button
                          onClick={() => handleCopyLink(m.meetingId)}
                          className="p-2 text-gray-500 hover:text-[#0B5CFF] hover:bg-gray-100 rounded-lg transition"
                          title="Copy Invite Link"
                        >
                          {copiedId === m.meetingId ? (
                            <CheckCircle className="w-4 h-4 text-green-500 animate-pulse" />
                          ) : (
                            <Link className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          onClick={() => onDeleteMeeting(m.meetingId)}
                          className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition"
                          title="Cancel Meeting"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onJoinMeeting(m.meetingId)}
                          className="px-4 py-1.5 text-xs font-bold text-white bg-[#0B5CFF] hover:bg-[#004BE5] rounded-lg transition shadow-xs"
                        >
                          Join
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Smart Date/Time Panel & Recent/Instant Meetings (Cols: 8-12) */}
        <div className="lg:col-span-5 flex flex-col space-y-8">
          
          {/* Date & Time Live Clock Box */}
          <div className="relative bg-gradient-to-br from-indigo-900 via-[#131E3A] to-slate-950 text-white rounded-3xl p-6 shadow-xl border border-white/5 overflow-hidden flex flex-col justify-between h-48">
            {/* Background vector rings */}
            <div className="absolute top-0 right-0 w-36 h-36 bg-[#0B5CFF]/10 rounded-full filter blur-xl"></div>
            <div className="absolute bottom-0 left-0 w-24 h-24 bg-indigo-500/10 rounded-full filter blur-xl"></div>
            
            <div className="relative flex justify-between items-start">
              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-slate-400/80">Local System Time</span>
                <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-white to-slate-200 mt-1">
                  {formatTime(time)}
                </p>
              </div>
              <div className="bg-white/10 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10 text-[10px] font-bold uppercase tracking-wider text-indigo-200">
                LIVE CLOCK
              </div>
            </div>

            <div className="relative border-t border-white/10 pt-4 mt-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-300">{formatDate(time)}</p>
                <p className="text-[10px] font-bold text-slate-400 mt-0.5">Timezone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
              </div>
              <Video className="w-8 h-8 text-[#0B5CFF]/45 shrink-0" />
            </div>
          </div>

          {/* Recent and Instant Meetings Section */}
          <div className="bg-white rounded-2xl shadow-xs border border-gray-200 overflow-hidden flex-1 flex flex-col">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold uppercase text-gray-400 tracking-wider">Recent / Instant Meetings</h3>
              <Info className="w-4 h-4 text-gray-400" title="Shows instant meetings and older historical logs." />
            </div>

            {recentMeetings.length === 0 ? (
              <div className="p-8 text-center flex-1 flex flex-col items-center justify-center text-gray-400">
                <Monitor className="w-10 h-10 mb-2 stroke-[1.5] opacity-40" />
                <p className="text-xs font-semibold text-center">No recent sessions found</p>
                <p className="text-[10px] mt-1 text-center max-w-[200px]">Create a "New Meeting" to start an instant meeting logs.</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100 overflow-y-auto flex-1 max-h-72">
                {recentMeetings.map(m => {
                  return (
                    <div key={m.meetingId} className="p-4 flex items-center justify-between gap-3 hover:bg-gray-50/50 transition">
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-gray-800 truncate">{m.title}</h4>
                        <p className="text-[10px] text-gray-400 font-medium mt-0.5">
                          ID: {m.meetingId} {m.isInstant && <span className="ml-1 px-1 bg-orange-50 text-orange-600 rounded-sm font-bold text-[8px] uppercase">Instant</span>}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleCopyLink(m.meetingId)}
                          className="p-1.5 text-gray-400 hover:text-[#0B5CFF] hover:bg-gray-100 rounded-md transition"
                          title="Copy Link"
                        >
                          {copiedId === m.meetingId ? (
                            <CheckCircle className="w-3.5 h-3.5 text-green-500" />
                          ) : (
                            <Link className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          onClick={() => onJoinMeeting(m.meetingId)}
                          className="px-3 py-1 text-[10px] font-bold text-gray-700 hover:text-white hover:bg-[#0B5CFF] border border-gray-300 hover:border-[#0B5CFF] rounded-md transition"
                        >
                          Rejoin
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

      </main>

      {/* Footer credits and information */}
      <footer className="bg-white border-t border-gray-100 py-4 text-center text-[10px] text-gray-400 font-semibold select-none mt-auto">
        Zoom Fullstack Web Platform Clone • Designed with Vite, React 19, SQLite & WebSockets Signaling Server.
      </footer>
    </div>
  );
}

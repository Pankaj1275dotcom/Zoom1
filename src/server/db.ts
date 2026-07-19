import fs from 'fs/promises';
import path from 'path';
import { Meeting } from '../types.js';

const DB_FILE = path.resolve(process.cwd(), 'zoom_db.json');

interface Schema {
  meetings: any[];
  chat_messages: any[];
}

let loadedData: Schema | null = null;
let writeQueuePromise = Promise.resolve();

// Thread-safe / async-safe queued writer to prevent file corruption
async function saveDb() {
  if (!loadedData) return;
  const dataToSave = loadedData;
  await new Promise<void>((resolve, reject) => {
    writeQueuePromise = writeQueuePromise
      .then(async () => {
        try {
          await fs.writeFile(DB_FILE, JSON.stringify(dataToSave, null, 2), 'utf-8');
          resolve();
        } catch (err) {
          reject(err);
        }
      })
      .catch((err) => {
        console.error('Failed to write JSON DB file:', err);
        resolve(); // resolve so queue can proceed
      });
  });
}

export async function getDb() {
  if (loadedData) {
    return loadedData;
  }

  try {
    const raw = await fs.readFile(DB_FILE, 'utf-8');
    loadedData = JSON.parse(raw);
    console.log('Successfully loaded existing JSON database from:', DB_FILE);
  } catch (err: any) {
    if (err.code === 'ENOENT') {
      console.log('JSON DB file not found. Creating a new one and seeding sample records...');
      loadedData = { meetings: [], chat_messages: [] };
      await seedDb(loadedData);
      await saveDb();
    } else {
      console.error('Error loading JSON DB file, initializing empty state:', err);
      loadedData = { meetings: [], chat_messages: [] };
    }
  }

  return loadedData;
}

async function seedDb(data: Schema) {
  const now = new Date();

  // Past meetings (Recent)
  const yesterdaySync = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  yesterdaySync.setHours(11, 0, 0, 0);

  const UIReview = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
  UIReview.setHours(16, 0, 0, 0);

  const projectKickoff = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
  projectKickoff.setHours(9, 30, 0, 0);

  // Upcoming meetings
  const assignmentEval = new Date(now.getTime());
  assignmentEval.setHours(14, 0, 0, 0); // Today at 2 PM

  const dailyStandup = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  dailyStandup.setHours(10, 0, 0, 0); // Tomorrow at 10 AM

  const codeReview = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  codeReview.setHours(15, 30, 0, 0); // 3 days from now at 3:30 PM

  const toLocalISO = (d: Date) => d.toISOString();

  data.meetings = [
    {
      meeting_id: '984-210-5321',
      title: 'SDE Assignment Evaluation Interview',
      description: 'Demonstration and review of Zoom Clone fullstack features, database schema design, WebSocket syncing, and user experience.',
      scheduled_time: toLocalISO(assignmentEval),
      duration_minutes: 45,
      is_instant: 0,
      created_at: toLocalISO(new Date(now.getTime() - 1 * 60 * 60 * 1000))
    },
    {
      meeting_id: '354-912-4021',
      title: 'Daily Standup Meeting',
      description: 'Review development progress, coordinate subtasks, and discuss blocking issues.',
      scheduled_time: toLocalISO(dailyStandup),
      duration_minutes: 30,
      is_instant: 0,
      created_at: toLocalISO(new Date(now.getTime() - 2 * 60 * 60 * 1000))
    },
    {
      meeting_id: '721-085-3944',
      title: 'Zoom App Demo & Code Review',
      description: 'Review backend routes, WebSocket scalability, responsive tailwind UI, and database queries.',
      scheduled_time: toLocalISO(codeReview),
      duration_minutes: 60,
      is_instant: 0,
      created_at: toLocalISO(new Date(now.getTime() - 3 * 60 * 60 * 1000))
    },
    {
      meeting_id: '501-382-7195',
      title: 'SDE Team Sync & Architecture Planning',
      description: 'Discuss SQLite schema layout, Next.js page structure, state synchronization over WebSockets, and media stream mock controls.',
      scheduled_time: toLocalISO(yesterdaySync),
      duration_minutes: 60,
      is_instant: 0,
      created_at: toLocalISO(new Date(yesterdaySync.getTime() - 4 * 60 * 60 * 1000))
    },
    {
      meeting_id: '821-471-0294',
      title: 'UI/UX Review: Zoom Web App Clone',
      description: 'Walkthrough visual elements, pixel-perfect layout comparisons, interactive modals, and transition animations.',
      scheduled_time: toLocalISO(UIReview),
      duration_minutes: 45,
      is_instant: 0,
      created_at: toLocalISO(new Date(UIReview.getTime() - 6 * 60 * 60 * 1000))
    },
    {
      meeting_id: '125-983-4720',
      title: 'Initial Kickoff Session',
      description: 'Project assignment kickoff. Establishing objectives, key performance indicators, and deliverables for the SDE submission.',
      scheduled_time: toLocalISO(projectKickoff),
      duration_minutes: 30,
      is_instant: 0,
      created_at: toLocalISO(new Date(projectKickoff.getTime() - 10 * 60 * 60 * 1000))
    }
  ];

  console.log('Successfully seeded JSON DB with default records.');
}

export async function getAllMeetings(): Promise<Meeting[]> {
  const db = await getDb();
  
  // Clone array to avoid external mutations
  const list = [...db.meetings];

  // SQLite sort order: ORDER BY datetime(scheduled_time) ASC, datetime(created_at) DESC
  // Under SQLite ASC, nulls are placed first
  list.sort((a, b) => {
    const timeA = a.scheduled_time ? new Date(a.scheduled_time).getTime() : 0;
    const timeB = b.scheduled_time ? new Date(b.scheduled_time).getTime() : 0;
    
    if (timeA !== timeB) {
      return timeA - timeB;
    }
    
    const createdA = new Date(a.created_at).getTime();
    const createdB = new Date(b.created_at).getTime();
    return createdB - createdA; // DESC
  });

  return list.map(r => ({
    meetingId: r.meeting_id,
    title: r.title,
    description: r.description || '',
    scheduledTime: r.scheduled_time,
    durationMinutes: r.duration_minutes,
    createdAt: r.created_at,
    isInstant: r.is_instant === 1
  }));
}

export async function getMeetingById(id: string): Promise<Meeting | null> {
  const db = await getDb();
  const r = db.meetings.find(m => m.meeting_id === id);
  if (!r) return null;
  return {
    meetingId: r.meeting_id,
    title: r.title,
    description: r.description || '',
    scheduledTime: r.scheduled_time,
    durationMinutes: r.duration_minutes,
    createdAt: r.created_at,
    isInstant: r.is_instant === 1
  };
}

export async function createMeeting(m: Omit<Meeting, 'createdAt'>): Promise<Meeting> {
  const db = await getDb();
  const createdAt = new Date().toISOString();
  
  const newRecord = {
    meeting_id: m.meetingId,
    title: m.title,
    description: m.description,
    scheduled_time: m.scheduledTime,
    duration_minutes: m.durationMinutes,
    created_at: createdAt,
    is_instant: m.isInstant ? 1 : 0
  };

  db.meetings.push(newRecord);
  await saveDb();

  return {
    ...m,
    createdAt
  };
}

export async function deleteMeeting(id: string): Promise<boolean> {
  const db = await getDb();
  const initialLength = db.meetings.length;
  db.meetings = db.meetings.filter(m => m.meeting_id !== id);
  
  if (db.meetings.length < initialLength) {
    // Cascading delete on associated chat messages
    db.chat_messages = db.chat_messages.filter(msg => msg.meeting_id !== id);
    await saveDb();
    return true;
  }
  return false;
}

export async function getMessages(meetingId: string) {
  const db = await getDb();
  const filtered = db.chat_messages.filter(msg => msg.meeting_id === meetingId);
  
  // Sort: datetime(timestamp) ASC
  filtered.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  
  return filtered;
}

export async function addMessage(msg: { id: string; meetingId: string; senderId: string; senderName: string; text: string; timestamp: string }) {
  const db = await getDb();
  
  const newMsgRecord = {
    id: msg.id,
    meeting_id: msg.meetingId,
    sender_id: msg.senderId,
    sender_name: msg.senderName,
    text: msg.text,
    timestamp: msg.timestamp
  };

  db.chat_messages.push(newMsgRecord);
  await saveDb();
}

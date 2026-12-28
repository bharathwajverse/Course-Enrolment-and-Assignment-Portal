import dns from 'node:dns';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { getLogDir, getUploadDir, PROJECT_ROOT } from '../utils/constants.js';

dotenv.config({ path: path.join(PROJECT_ROOT, '.env'), quiet: true });

function ensureSrvDns(mongoUri) {
  if (!String(mongoUri || '').startsWith('mongodb+srv://')) return;
  const servers = dns.getServers();
  if (!servers.length || servers.every((ip) => ip === '127.0.0.1' || ip === '::1')) {
    dns.setServers(['1.1.1.1', '8.8.8.8']);
  }
}

export async function ensureRuntimeDirs() {
  const logDir = getLogDir();
  const uploadDir = getUploadDir();
  await Promise.all([
    mkdir(logDir, { recursive: true }),
    mkdir(path.join(uploadDir, 'submissions'), { recursive: true }),
  ]);
  return { logDir, uploadDir };
}

export async function connectDb() {
  await ensureRuntimeDirs();

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not set in backend/.env');
  }

  ensureSrvDns(uri);
  const dbName = process.env.MONGODB_DB || 'lg4_course_portal';
  await mongoose.connect(uri, {
    dbName,
    family: 4,
    autoSelectFamily: false,
    serverSelectionTimeoutMS: 20000,
    socketTimeoutMS: 45000,
  });

  console.log(`MongoDB connected (${mongoose.connection.name})`);
  return mongoose.connection;
}

export async function closeDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

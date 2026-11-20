import pg from 'pg';
import dotenv from 'dotenv';
import { getDatabaseOptions } from './db-config.js';

dotenv.config();

const db = new pg.Pool(getDatabaseOptions());

export default db;
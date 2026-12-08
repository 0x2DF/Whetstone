import { adminDatabaseSettings } from '../config.js';
import { migrate } from '../migrate.js';

await migrate(adminDatabaseSettings());

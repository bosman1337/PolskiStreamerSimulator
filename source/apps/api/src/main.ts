import 'reflect-metadata';
import { bootstrap } from './bootstrap.js';

void bootstrap(Number(process.env.PORT ?? 3000));

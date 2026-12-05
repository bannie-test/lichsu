#!/usr/bin/env node
// (Bước 1 — tạm thời) Bước 2 sẽ thay bằng trình dựng dữ liệu từ vault Obsidian.
import { mkdir, writeFile } from 'node:fs/promises';
await mkdir('public/data', { recursive: true });
await writeFile('public/data/graph.json', JSON.stringify({ nodes: [], links: [] }));

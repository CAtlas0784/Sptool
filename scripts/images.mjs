// ดึงรูปเกมจาก repo private มาไว้ใน .images ใช้สิทธิ์ git ของเครื่อง ไม่มี token อยู่ในเว็บ
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const REPO = process.env.IMAGE_REPO ?? 'https://github.com/Argent-evidence/evidence.git';
const DIRECTORY = '.images';
const git = (...args) => {
  const { status } = spawnSync('git', args, { stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
};

if (existsSync(DIRECTORY)) {
  git('-C', DIRECTORY, 'pull', '--ff-only', '--depth', '1');
} else {
  // เว็บใช้เฉพาะรูปที่จัดตาม ID โฟลเดอร์ ui/ ใหญ่และไม่ได้ใช้ จึงไม่โหลดมา
  git('clone', '--depth', '1', '--filter=blob:none', '--no-checkout', REPO, DIRECTORY);
  git('-C', DIRECTORY, 'sparse-checkout', 'set', '--no-cone', '/*', '!/ui/');
  git('-C', DIRECTORY, 'checkout');
}

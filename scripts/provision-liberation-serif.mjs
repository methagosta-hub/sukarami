import { mkdirSync, mkdtempSync, readFileSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const url = 'https://github.com/liberationfonts/liberation-fonts/files/7261482/liberation-fonts-ttf-2.1.5.tar.gz';
const expected = '7191c669bf38899f73a2094ed00f7b800553364f90e2637010a69c0e268f25d0';
const target = join(process.cwd(), 'public/fonts/liberation-serif');
const hashes = {
 'LiberationSerif-Regular.ttf':'058ea80864aef09a23f45cbec2bb5400bc3dfbdea01c3f10538a21fcb497fb74',
 'LiberationSerif-Bold.ttf':'d754ba427cfe0bca54ae052384baa8f842da5bd6550ad4da024ac441e7a7d5ce',
 'LiberationSerif-Italic.ttf':'0e3dea9f8d613e006ccfa62201f33e265d19167bd0907725c3e145368b04fc2e',
 'LiberationSerif-BoldItalic.ttf':'f17db8af71e24d2066b587546021d4f0b296be389512b658dec3c09affeb11a7',
 'LICENSE':'93fed46019c38bbe566b479d22148e2e8a1e85ada614accb0211c37b2c61c19b'
};
const sha = data => createHash('sha256').update(data).digest('hex');
function valid(dir) { try { return Object.entries(hashes).every(([file, hash]) => sha(readFileSync(join(dir,file))) === hash); } catch { return false; } }
if (!valid(target)) {
 const temp = mkdtempSync(join(tmpdir(),'bj-fonts-'));
 try {
  const response = await fetch(url, {signal: AbortSignal.timeout(60000)});
  if (!response.ok) throw new Error('Font download failed: '+response.status);
  const archive = Buffer.from(await response.arrayBuffer());
  if (sha(archive) !== expected) throw new Error('Font archive checksum mismatch');
  const { writeFileSync } = await import('node:fs');
  const file = join(temp,'fonts.tar.gz'); writeFileSync(file,archive);
  execFileSync('tar',['-xzf',file,'-C',temp]);
  const source = join(temp,'liberation-fonts-ttf-2.1.5');
  if (!valid(source)) throw new Error('Font or license checksum mismatch');
  mkdirSync(target,{recursive:true});
  for (const name of Object.keys(hashes)) copyFileSync(join(source,name),join(target,name));
 } finally { rmSync(temp,{recursive:true,force:true}); }
}
console.log('Liberation Serif 2.1.5 and OFL license verified');

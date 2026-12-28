import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import path from 'node:path';
import { blobId } from '../skills/auto-website/scripts/_lib/bundle.mjs';

// Whole directories from the final seven-skill release (513a1d3). Extra files invalidate ownership.
const legacyHashes = {
  "seo-research-planner": "065f13bdfc778d167fb21acfed5bb3b085762d7f89c68e5974c1eee3264c6283",
  "seo-copywriter": "a64d4fb6fc20810ac98cf5a1f3d3b2d2a487147e1d4bfaeb01f54edf503d16b1",
  "astro-ui-builder": "819d8dc5cc4a422730fe607ac1800870a2d08ebd2cbb45c8f873e96a3a450490",
  "media-asset-producer": "b73206d09f1cd2d67724fdb6cd1b299e6b8300e98dd6cd26793bd99f3f1fc41c",
  "google-oauth-configurator": "bec333f1dad7b6136c71bb8d9a72083d473c2d152abc143d7909b45f35894606",
  "site-deployer": "91592ca551759bb3c7f055f2f4615d31b6b76cd871e1c79b30dc3866119cdd8e",
  "site-builder-orchestrator": "f96140b3da46ff7d59204c11694be093d6b031a946bdc2454cbb1f0992a1d890"
};

function fingerprint(dir, normalize) {
  const entries = [];
  function visit(folder, prefix) {
    for (const item of readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, item.name);
      if (item.isDirectory()) visit(file, prefix + item.name + '/');
      else {
        if (!item.isFile()) throw new Error('Unknown legacy entry');
        let bytes = readFileSync(file);
        if (normalize && !bytes.includes(0)) {
          bytes = Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');
        }
        entries.push(prefix + item.name + ' ' + blobId(bytes));
      }
    }
  }
  visit(dir, '');
  return createHash('sha256').update(entries.sort().join('\n')).digest('hex');
}

export function migrateLegacySkills(skillsRoot) {
  const root = realpathSync(skillsRoot);
  const removed = [], retained = [];
  for (const [name, digest] of Object.entries(legacyHashes)) {
    const dir = path.join(root, name);
    const stat = lstatSync(dir, { throwIfNoEntry: false });
    if (!stat) continue;
    let verified = false;
    try {
      verified = stat.isDirectory() && realpathSync(dir) === dir &&
        (fingerprint(dir, false) === digest || fingerprint(dir, true) === digest);
    } catch {
      // Unknown files, links and inaccessible directories always stay in place.
    }
    if (!verified) {
      retained.push(dir);
      continue;
    }
    rmSync(dir, { recursive: true });
    removed.push(dir);
  }
  return { removed, retained };
}

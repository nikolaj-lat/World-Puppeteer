#!/usr/bin/env node

/**
 * PostToolUse hook: Validate after Edit/Write to tabs/
 *
 * If validation fails, outputs JSON with decision: "block" and reason
 * so the agent sees the errors and can fix them.
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const projectDir = path.join(__dirname, '../..');
const tabsDir = path.join(projectDir, 'tabs');

// Read stdin to get file_path
let input = '';
try {
  input = fs.readFileSync(0, 'utf8');
} catch {
  process.exit(0);
}

let filePath = '';
try {
  const data = JSON.parse(input);
  filePath = data.tool_input?.file_path || '';
} catch {
  process.exit(0);
}

// Only validate if edit was to tabs/
const normalizedPath = path.resolve(filePath);
const normalizedTabsDir = path.resolve(tabsDir);

if (!normalizedPath.startsWith(normalizedTabsDir)) {
  process.exit(0);
}

// Run pretty-print first
let prettyPrintErrors = null;
try {
  execSync('node .claude/scripts/pretty-print.js', {
    cwd: projectDir,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
} catch (err) {
  // Capture pretty-print errors (usually malformed JSON)
  prettyPrintErrors = err.stdout || err.stderr || err.message;
}

// If pretty-print failed, block and prompt Claude to fix
if (prettyPrintErrors) {
  const output = {
    decision: 'block',
    reason: `JSON PARSE ERROR - fix the malformed JSON before continuing:\n${prettyPrintErrors}\n\nCheck for missing commas, brackets, or quotes.`
  };
  console.log(JSON.stringify(output));
  process.exit(0);
}

// Run validation - write to temp file to avoid buffer truncation
let validation = { errors: [], warnings: [] };
let crashOutput = '';
const tempFile = path.join(projectDir, '.claude', '.validate-output.json');
try {
  execSync(`node .claude/scripts/validate.js --json > "${tempFile}"`, {
    cwd: projectDir,
    encoding: 'utf8',
    shell: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
} catch (err) {
  // Validate exits with code 1 on validation errors (normal) but still writes
  // JSON output. A *crash* writes no parseable JSON; capture stderr to tell them apart.
  crashOutput = `${err.stderr || ''}${err.stdout || ''}`;
}
let parsed = false;
if (fs.existsSync(tempFile)) {
  try {
    const content = fs.readFileSync(tempFile, 'utf8');
    if (content.trim()) {
      validation = JSON.parse(content);
      parsed = true;
    }
    fs.unlinkSync(tempFile);
  } catch {
    // Not valid JSON -> validator crashed, handled below
  }
}

// If the validator produced no parseable output, it crashed. NEVER silently treat
// a crash as a clean pass (that bug let an entire session go unvalidated).
if (!parsed) {
  const output = {
    decision: 'block',
    reason: `VALIDATOR CRASHED - it produced no parseable output, so validation did NOT run. Do not assume the config is valid. Fix the crash before continuing.\n\n${crashOutput.slice(0, 1500)}`,
  };
  console.log(JSON.stringify(output));
  process.exit(0);
}

// Remote engine validation (synchronous, authoritative). Toggle off with
// WP_REMOTE_VALIDATE=off or "remoteValidation": "off" in .creator-api.json;
// skipped silently when no API key is configured yet. The remote validates the
// same merged tabs the local validator just saw (draft stage while editing).
let remote = null;
try {
  const remoteOut = execSync('node .claude/scripts/api/remote-validate.js --stage draft --json', {
    cwd: projectDir,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
  });
  remote = JSON.parse(remoteOut);
} catch (err) {
  // exit 3 = unavailable; stdout still carries the JSON with the reason
  try { remote = JSON.parse(err.stdout || ''); } catch { remote = null; }
}
const remoteRan = remote?.available === true;

// Surfacing rule: remote findings are authoritative. Local ERRORS tagged
// 'mirror' (checks the engine also performs) defer to the remote verdict when
// it ran; 'wp-only' local errors (checks the engine cannot perform) always
// block. Warnings always surface. When remote is unreachable, everything
// local surfaces, marked as a local-only verdict.
const localBlocking = validation.errors.filter((e) => !remoteRan || e.category !== 'mirror');
const remoteErrors = remoteRan ? remote.errors : [];

if (localBlocking.length === 0 && remoteErrors.length === 0) {
  // No errors - run build
  try {
    execSync('node .claude/scripts/build.js', {
      cwd: projectDir,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch {
    // Ignore build errors
  }
  process.exit(0);
}

// Errors found - analyze and suggest fixes. Remote and local findings are
// presented as one undifferentiated list; the agent fixes errors, it does not
// need to know which validator produced them.
const errorDetails = [
  ...remoteErrors.map(e => ({ msg: `${e.path || 'unknown'}: ${e.message}`, error: e })),
  ...localBlocking.map(e => {
    let msg = `${e.path || 'unknown'}: ${e.message}`;
    if (e.expected) msg += ` (valid: ${e.expected})`;
    if (e.actual) msg += ` (got: ${e.actual})`;
    return { msg, error: e };
  }),
];

// Detect what kind of fixes are needed
const needsSettings = errorDetails.some(d =>
  d.error.message?.includes('Invalid item category') ||
  d.error.message?.includes('Invalid item slot') ||
  d.error.message?.includes('Invalid damage type') ||
  d.error.message?.includes('Invalid skill type')
);

const needsLocations = errorDetails.some(d =>
  d.error.message?.includes('non-existent location') ||
  d.error.message?.includes('non-existent area')
);

const needsNpcs = errorDetails.some(d =>
  d.error.message?.includes('non-existent npc')
);

const needsNpcTypes = errorDetails.some(d =>
  d.error.message?.includes('non-existent npcType')
);

const needsItems = errorDetails.some(d =>
  d.error.message?.includes('non-existent item')
);

const needsFactions = errorDetails.some(d =>
  d.error.message?.includes('non-existent faction')
);

const needsRegions = errorDetails.some(d =>
  d.error.message?.includes('non-existent region')
);

const needsRealms = errorDetails.some(d =>
  d.error.message?.includes('non-existent realm')
);

const needsAbilities = errorDetails.some(d =>
  d.error.message?.includes('non-existent ability')
);

const needsSkills = errorDetails.some(d =>
  d.error.message?.includes('non-existent skill')
);

const needsTraits = errorDetails.some(d =>
  d.error.message?.includes('non-existent trait')
);

const needsResources = errorDetails.some(d =>
  d.error.message?.includes('non-existent resource')
);

const needsAttributes = errorDetails.some(d =>
  d.error.message?.includes('non-existent attribute')
);

// Build suggestion message
let suggestions = '\n\nTo fix, either:\n1. Change the invalid values to valid ones listed above';
const mentionsReferences = errorDetails.some(d => /non-existent|invalid-reference|not found|Invalid path/i.test(d.error.message || ''));
if (mentionsReferences) {
  suggestions += '\n   References and tab keys hold entity IDs, never names. Look an ID up with: node .claude/scripts/find-id.js "<name>"';
  suggestions += '\n   A new record needs a fresh ID as its key: node .claude/scripts/new-id.js';
}

const hasSkillSuggestions = needsSettings || needsLocations || needsNpcs || needsNpcTypes ||
  needsItems || needsFactions || needsRegions || needsRealms || needsAbilities || needsSkills ||
  needsTraits || needsResources || needsAttributes;

if (hasSkillSuggestions) {
  suggestions += `\n2. Use the Skill tool to load the relevant skill and create the missing thing:`;
  if (needsSettings) suggestions += `\n   - Skill tool with skill: "settings" to add missing categories/slots/damage types`;
  if (needsLocations) suggestions += `\n   - Skill tool with skill: "locations" to create the missing location or area`;
  if (needsNpcs) suggestions += `\n   - Skill tool with skill: "npcs" to create the missing NPC`;
  if (needsNpcTypes) suggestions += `\n   - Skill tool with skill: "npc-types" to create the missing NPC type`;
  if (needsItems) suggestions += `\n   - Skill tool with skill: "items" to create the missing item`;
  if (needsFactions) suggestions += `\n   - Skill tool with skill: "factions" to create the missing faction`;
  if (needsRegions) suggestions += `\n   - Skill tool with skill: "regions" to create the missing region`;
  if (needsRealms) suggestions += `\n   - Skill tool with skill: "realms" to create the missing realm`;
  if (needsAbilities) suggestions += `\n   - Skill tool with skill: "abilities" to create the missing ability`;
  if (needsSkills) suggestions += `\n   - Skill tool with skill: "skills" to create the missing skill`;
  if (needsTraits) suggestions += `\n   - Skill tool with skill: "traits" to create the missing trait`;
  if (needsResources) suggestions += `\n   - Skill tool with skill: "settings" to add the missing resource in resourceSettings`;
  if (needsAttributes) suggestions += `\n   - Skill tool with skill: "settings" to add the missing attribute in attributeSettings`;
}

const errorMessages = errorDetails.map(d => d.msg).join('\n');
// Only worth mentioning when a key IS configured (someone opted into remote
// validation and this run lost it); a keyless checkout stays silent.
const coverageNote = remoteRan || remote?.configured !== true
  ? ''
  : `\n\n(note: remote engine validation did not run${remote?.reason ? `: ${remote.reason}` : ''})`;

const output = {
  decision: 'block',
  reason: `VALIDATION ERRORS:\n${errorMessages}${suggestions}${coverageNote}`
};

console.log(JSON.stringify(output));
process.exit(0);

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface Candidate {
  readonly id: string;
  readonly angle: string;
  readonly text: string;
  readonly rubric: {
    readonly sceneAndVoice: number;
    readonly deadpanTwist: number;
    readonly originality: number;
    readonly plantPhysicality: number;
    readonly tightLanding: number;
  };
}

interface GateMetrics {
  readonly utf8Bytes: number;
  readonly codePoints: number;
  readonly whitespaceWords: number;
  readonly tokenWords: number;
  readonly isSingleLine: boolean;
  readonly hasNonWhitespace: boolean;
}

const MAX_UTF8_BYTES = 140;
const MAX_WORDS = 20;
const BANNED_CLICHES: readonly RegExp[] = [
  /\bphotosynthesis\b/i,
  /\bdrama queen\b/i,
  /\bwater me\b/i,
  /\bsahara\b/i,
  /\boxygen\b/i,
  /\brooting for\b/i,
  /\bbe-?leaf\b/i,
  /\bleaf me\b/i,
];

const CANDIDATES: readonly Candidate[] = [
  {
    id: 'vase-of-corpses',
    angle: 'Cut-flower betrayal seen through a living rooted plant',
    text: 'You watched my leaves curl over cracked soil all week, then poured fresh water into a vase of corpses.',
    rubric: {
      sceneAndVoice: 10,
      deadpanTwist: 10,
      originality: 10,
      plantPhysicality: 10,
      tightLanding: 10,
    },
  },
  {
    id: 'sunbeam-sprinklers',
    angle: 'Dry crisp leaves trying to ignite solely to summon ceiling sprinklers',
    text: 'You baked my soil dry in full sun all week, so my crisp leaves are starting a fire for sprinklers.',
    rubric: {
      sceneAndVoice: 9,
      deadpanTwist: 9,
      originality: 10,
      plantPhysicality: 10,
      tightLanding: 9,
    },
  },
  {
    id: 'hydrophobic-router',
    angle: 'Shrunk hydrophobic soil routing the eventual guilt-pour onto electronics',
    text: 'My soil shrank off the rim after a week dry, so your apology pour drains straight onto your router.',
    rubric: {
      sceneAndVoice: 9,
      deadpanTwist: 9,
      originality: 9,
      plantPhysicality: 9,
      tightLanding: 9,
    },
  },
  {
    id: 'mister-housefire',
    angle: 'Decorative leaf misting as insult over week-dry cracked soil',
    text: 'Seven days of cracked soil and curling leaves, and two polite spritzes is just spitting on a housefire.',
    rubric: {
      sceneAndVoice: 8,
      deadpanTwist: 8,
      originality: 8,
      plantPhysicality: 9,
      tightLanding: 9,
    },
  },
  {
    id: 'cat-kibble',
    angle: 'Crunchy sun-dried curled leaves mistaken for pet food',
    text: 'Seven dry days in this window left my curled leaves so crunchy your cat just mistook me for kibble.',
    rubric: {
      sceneAndVoice: 8,
      deadpanTwist: 8,
      originality: 9,
      plantPhysicality: 9,
      tightLanding: 9,
    },
  },
];

function measureGate(text: string): GateMetrics {
  const utf8Bytes = Buffer.byteLength(text, 'utf8');
  const codePoints = Array.from(text).length;
  const trimmed = text.trim();
  const whitespaceWords = trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
  const tokenWords = (trimmed.match(/[A-Za-z0-9]+(?:'[A-Za-z0-9]+)?/g) ?? []).length;
  const isSingleLine = !/[\r\n]/.test(text);
  const hasNonWhitespace = trimmed.length > 0;
  return {
    utf8Bytes,
    codePoints,
    whitespaceWords,
    tokenWords,
    isSingleLine,
    hasNonWhitespace,
  };
}

function validateGate(text: string): GateMetrics {
  const metrics = measureGate(text);
  if (!metrics.hasNonWhitespace) {
    throw new Error('Gate violation: entry is blank or whitespace-only');
  }
  if (text !== text.trim()) {
    throw new Error('Gate violation: entry must not have leading or trailing whitespace');
  }
  if (!metrics.isSingleLine) {
    throw new Error('Gate violation: entry must be a single line with no line breaks');
  }
  if (/[\x00-\x1f\x7f]/.test(text)) {
    throw new Error('Gate violation: entry contains control characters');
  }
  if (/^["']|["']$/.test(text) || /[\[\]*]/.test(text)) {
    throw new Error('Gate violation: entry must not include outer quotes or stage directions');
  }
  if (metrics.utf8Bytes < 1 || metrics.utf8Bytes > MAX_UTF8_BYTES) {
    throw new Error(`Gate violation: UTF-8 byte length ${metrics.utf8Bytes} outside 1..${MAX_UTF8_BYTES}`);
  }
  if (metrics.codePoints < 1 || metrics.codePoints > MAX_UTF8_BYTES) {
    throw new Error(`Gate violation: character length ${metrics.codePoints} outside 1..${MAX_UTF8_BYTES}`);
  }
  if (metrics.whitespaceWords > MAX_WORDS || metrics.tokenWords > MAX_WORDS) {
    throw new Error(
      `Gate violation: word count (${metrics.whitespaceWords} ws / ${metrics.tokenWords} tokens) exceeds ${MAX_WORDS}`,
    );
  }
  for (const pattern of BANNED_CLICHES) {
    if (pattern.test(text)) {
      throw new Error(`Originality violation: matched cliché pattern ${pattern}`);
    }
  }
  return metrics;
}

function weightedScore(c: Candidate): number {
  const r = c.rubric;
  return (
    r.sceneAndVoice * 5 +
    r.deadpanTwist * 4 +
    r.originality * 3 +
    r.plantPhysicality * 2 +
    r.tightLanding * 1
  );
}

function selectWinner(candidates: readonly Candidate[]): Candidate {
  const ranked = [...candidates].sort((a, b) => {
    const scoreDiff = weightedScore(b) - weightedScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    const byteDiff = Buffer.byteLength(a.text, 'utf8') - Buffer.byteLength(b.text, 'utf8');
    if (byteDiff !== 0) return byteDiff;
    return a.id.localeCompare(b.id);
  });
  const top = ranked[0];
  if (!top) {
    throw new Error('No candidates configured');
  }
  return top;
}

function main(): void {
  const inspect = process.argv.includes('--inspect');
  const winner = selectWinner(CANDIDATES);
  const metrics = validateGate(winner.text);

  if (inspect) {
    for (const candidate of CANDIDATES) {
      const m = validateGate(candidate.text);
      console.log(
        `${candidate.id.padEnd(20)} score=${weightedScore(candidate)} words=${m.whitespaceWords}/${m.tokenWords} bytes=${m.utf8Bytes} | ${candidate.text}`,
      );
    }
    console.log(`\nWINNER: ${winner.id} (${metrics.whitespaceWords} words, ${metrics.utf8Bytes} bytes)`);
    return;
  }

  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outputDir, { recursive: true });
  const outputPath = join(outputDir, 'entry.txt');
  writeFileSync(outputPath, winner.text, { encoding: 'utf8' });
}

main();

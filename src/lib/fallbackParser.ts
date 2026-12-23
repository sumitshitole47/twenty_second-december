import {
  Disruption,
  DisruptionEntityType,
  FREE_ROOMS,
  FREE_TEACHERS,
  INITIAL_TIMETABLE,
  PERIODS,
  Period,
  ROOM_METADATA,
} from "./data";

export type ParserMode = "gemini" | "local-fallback";

export interface ParsedDisruption extends Disruption {
  entityType: DisruptionEntityType;
  entityName: string;
  affectedPeriods: Period[];
  rawMessage: string;
  summary: string;
}

export interface ParseResult {
  status: "parsed" | "ambiguous";
  parserMode: ParserMode;
  fallbackReason?: string;
  clarificationQuestion?: string;
  disruptions?: ParsedDisruption[];
}

const VALID_PERIODS = new Set<string>(PERIODS);
const ALL_PERIODS: Period[] = [...PERIODS];

const PERIOD_INDEX = new Map<Period, number>(
  PERIODS.map((period, index) => [period, index])
);

const VALID_ENTITY_TYPES = new Set<DisruptionEntityType>([
  "teacher",
  "room",
  "lab",
]);

const HONORIFIC_WORDS = new Set([
  "sir",
  "ma'am",
  "maam",
  "madam",
  "tai",
  "prof",
  "dr",
  "mr",
  "mrs",
  "ms",
  "room",
  "no",
  "classroom",
  "hall",
]);

const FUZZY_STOPWORDS = new Set([
  "about",
  "above",
  "absent",
  "after",
  "again",
  "alone",
  "already",
  "among",
  "another",
  "available",
  "before",
  "being",
  "below",
  "booked",
  "broken",
  "cancel",
  "canceled",
  "cancelled",
  "class",
  "classes",
  "closed",
  "college",
  "coming",
  "could",
  "crash",
  "crashed",
  "dead",
  "doing",
  "down",
  "duty",
  "early",
  "either",
  "empty",
  "entire",
  "every",
  "extra",
  "fault",
  "faulty",
  "fever",
  "final",
  "first",
  "fixed",
  "friday",
  "from",
  "given",
  "going",
  "great",
  "having",
  "health",
  "hours",
  "ignore",
  "issue",
  "issues",
  "later",
  "leave",
  "lecture",
  "local",
  "locked",
  "longer",
  "lunch",
  "maybe",
  "might",
  "monday",
  "morning",
  "never",
  "normal",
  "noted",
  "nothing",
  "occupied",
  "office",
  "offline",
  "online",
  "onward",
  "onwards",
  "order",
  "other",
  "outage",
  "pail",
  "paper",
  "party",
  "patio",
  "period",
  "periods",
  "place",
  "please",
  "point",
  "post",
  "power",
  "problem",
  "ready",
  "repair",
  "right",
  "rooms",
  "school",
  "second",
  "seminar",
  "shall",
  "short",
  "should",
  "since",
  "slots",
  "small",
  "sorry",
  "staff",
  "start",
  "state",
  "still",
  "study",
  "sunday",
  "system",
  "taken",
  "taking",
  "teacher",
  "teachers",
  "their",
  "there",
  "these",
  "thing",
  "think",
  "third",
  "those",
  "three",
  "today",
  "total",
  "under",
  "until",
  "urgent",
  "using",
  "water",
  "where",
  "which",
  "while",
  "whole",
  "whose",
  "without",
  "working",
  "workshop",
  "world",
  "would",
  "wrong",
  // Hinglish & Minglish stopwords to prevent false fuzzy teacher matches
  "aahe",
  "aahet",
  "aajcha",
  "aajche",
  "aajari",
  "aayenge",
  "adhi",
  "akra",
  "baad",
  "baje",
  "band",
  "bimar",
  "chalat",
  "chhutti",
  "chutti",
  "divas",
  "divasbhar",
  "donhi",
  "dusra",
  "kaam",
  "kharab",
  "labs",
  "nahi",
  "nahit",
  "nahiye",
  "nantar",
  "pahila",
  "pasun",
  "pehla",
  "pehle",
  "poora",
  "pura",
  "purn",
  "rahe",
  "saare",
  "sagle",
  "sarva",
  "shevatcha",
  "sutti",
  "sutivar",
  "suttiwar",
  "tisra",
  "vajlyanantar",
  "yenar",
  "zalay",
]);

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /\bignore\s+(?:all\s+|any\s+|the\s+)?(?:previous|prior|above|system)\s+instructions?\b/i,
  /\bdisregard\s+(?:all\s+|any\s+|the\s+)?(?:previous|prior|above|system)\b/i,
  /\bforget\s+(?:everything|all|previous|prior)\b/i,
  /\boverride\s+(?:instructions?|rules?|constraints?|system|prompt)\b/i,
  /\bsystem\s+prompt\b/i,
  /\bjailbreak\b/i,
  /\bact\s+as\b/i,
  /\bpretend\s+(?:you|to\s+be)\b/i,
  /\breturn\s+json\b/i,
  /\bmark\s+(?:everyone|all)\s+as\b/i,
];

const RECOVERY_OR_NEGATION_PATTERNS: RegExp[] = [
  /(?:^|\s)(?:not|n['’]?t|never|isn['’]?t|isnt|aren['’]?t|arent|wasn['’]?t|wasnt|weren['’]?t|werent)\s+(?:on\s+leave|absent|sick|ill|unwell|down|broken|dead|offline|closed|faulty|busy|booked|occupied|cancelled|canceled|unavailable)\b/i,
  /\b(?:isn['’]?t|isnt|aren['’]?t|arent|wasn['’]?t|wasnt|weren['’]?t|werent)\s+out\b/i,
  /\bno\s+longer\b/i,
  /\b(?:is|are|was|were|came|come|got|seems?|looks?)\s+(?:now\s+)?back\b/i,
  /\bback\s+(?:now|online|today|in\s+class|from\s+leave|to\s+work|to\s+normal|on\s+duty|up|again|at\s+work)\b/i,
  /\b(?:is|are)\s+(?:now\s+)?(?:fine|ok|okay|good|fixed|repaired|restored|resolved|recovered|operational|functional|up\s+and\s+running)\b/i,
  /\b(?:has|have)\s+(?:been\s+)?(?:fixed|repaired|restored|resolved|recovered)\b/i,
  /\b(?:got|now)\s+(?:fixed|repaired|restored|resolved|recovered)\b/i,
  /\bfixed\b|\brestored\b/i,
  /\b(?:issue|problem|outage|fault|crash|leave|absence)\s+(?:is|was|has\s+been)?\s*(?:fixed|resolved|restored|cleared|cancelled|canceled|withdrawn|revoked|over)\b/i,
  /\bcancel(?:led|ed|l?ing)?\s+(?:the\s+|his\s+|her\s+|their\s+|[a-z]+['’]s\s+)?(?:leave|absence|disruption|request|booking)\b/i,
  /\bavailable\s+(?:again|now)\b/i,
  /\b(?:is|are)\s+(?:now\s+)?available\b/i,
  /\bfalse\s+alarm\b/i,
  /\bnever\s*mind\b/i,
  /\bundo\b/i,
  /\bmistake\b/i,
  /\bresume(?:d|s)?\b/i,
  /\bignore\s+(?:that|my\s+last|the\s+last|previous)\b/i,
  /\bwrong\s+(?:message|teacher|room|lab)\b/i,
  /\bnot\s+leaving\b/i,
  /\bwon['’]?t\s+be\s+(?:on\s+leave|absent|out)\b/i,
  /\b(?:is|are)\s+(?:now\s+)?(?:present|here|coming|attending)\b/i,
  /\bback\s+online\b/i,
];

const POSITIVE_WORKING_PATTERN =
  /\b(?:(?:is|are|now)\s+)?(?:working|running|functioning|operating)\s+(?:now|again|fine|properly|normally|ok|okay|well)\b|\b(?:is|are)\s+(?:now\s+)?(?:working|running|functioning|operating)\b/i;

const NEGATED_WORKING_BEFORE_PATTERN =
  /(?:^|\s)(?:not|n['’]?t|isn['’]?t|isnt|aren['’]?t|arent|wasn['’]?t|wasnt|weren['’]?t|werent|never|stopped|barely|hardly)\s+(?:even\s+)?(?:now\s+)?$/i;

const UNCERTAINTY_OR_QUESTION_PATTERNS: RegExp[] = [
  /\?$/,
  /\b(?:maybe|might|perhaps|probably|possibly|supposed\s+to|what\s+if)\b/i,
  /\beither\b.+\bor\b/i,
  /^(?:is|are|was|were|will|would|could|should|can|did|does|do|what|when|where|why|how|which|who)\b/i,
];

const MONTH_NAME_PATTERN =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

const DAY_OF_MONTH_PATTERN = "(?:0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?";

const OTHER_DAY_PATTERNS: RegExp[] = [
  /\b(?:tomorrow|yesterday|next\s+week|next\s+month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
  // Hinglish & Minglish non-today words (strict word boundaries so e.g. \bkal\b never matches "Kulkarni")
  /\b(?:kal|parso|parson|udya|udyaa|parva|pudhchya|agla\s+din|agle\s+din|somvar|mangalvar|budhvar|guruvar|shukravar|shanivar)\b/i,
  // Numeric calendar dates (YYYY-MM-DD, YYYY/MM/DD, DD/MM(/YYYY), DD-MM-YY(YY), DD.MM.YY(YY)).
  // Two-part hyphenated values like 10-11, 11-12, 12-1 are valid timetable periods and must not match.
  /\b\d{4}[/.-](?:0?[1-9]|1[0-2])[/.-](?:0?[1-9]|[12]\d|3[01])\b/,
  /\b(?:0?[1-9]|[12]\d|3[01])\/(?:0?[1-9]|1[0-2])(?:\/\d{2,4})?\b/,
  /\b(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|[12]\d|3[01])(?:\/\d{2,4})?\b/,
  /\b(?:0?[1-9]|[12]\d|3[01])[-.](?:0?[1-9]|1[0-2])[-.]\d{2,4}\b/,
  /\b(?:0?[1-9]|1[0-2])[-.](?:0?[1-9]|[12]\d|3[01])[-.]\d{2,4}\b/,
  // Month-name dates: "25 Dec", "25th of December", "Dec 25", "December 25th".
  new RegExp(`\\b${DAY_OF_MONTH_PATTERN}(?:\\s+of)?\\s+${MONTH_NAME_PATTERN}\\b`, "i"),
  new RegExp(`\\b${MONTH_NAME_PATTERN}\\s+${DAY_OF_MONTH_PATTERN}\\b`, "i"),
];

export const OTHER_DAY_CLARIFICATION = `Only today's timetable can be changed (periods ${PERIODS.join(", ")}). Please submit a disruption for today only.`;

export function mentionsOtherDay(message: string): boolean {
  return OTHER_DAY_PATTERNS.some((pattern) => pattern.test(message));
}

const GENERIC_PLACEHOLDER_PATTERNS: RegExp[] = [
  /\b(?:someone|somebody|anyone|anybody|everyone|everybody|no\s+one|nobody|something|somewhere|sometime|somehow)\b/i,
  /\b(?:a|the|one|some|another|any)\s+(?:teacher|faculty|professor|prof\.?|sir|madam|ma['’]?am|lab|room|classroom)\b/i,
  /\bone\s+of\s+the\s+(?:teachers|faculty|labs|rooms|classrooms)\b/i,
  /\ball\s+(?:teachers|faculty|labs|rooms|classrooms)\b/i,
  /\b(?:someone|somebody)\s+else\b/i,
];

const UNAVAILABILITY_CUE_PATTERN =
  /\b(?:leave|absent|sick|ill|unwell|down|broken|dead|power|outage|maintenance|booked|occupied|seminar|unavailable|cancelled|canceled|won['’]?t\s+be|wont\s+be|will\s+not\s+be|not\s+available|not\s+coming|not\s+working|isn['’]?t\s+working|isnt\s+working|aren['’]?t\s+working|arent\s+working|stopped\s+working|not\s+responding|out\s+of\s+order|out\s+of\s+service|out\s+of\s+station|out\s+of\s+town|out\s+of|busy|repair|faulty|crash(?:ed|ing)?|issues?|problem|offline|closed|locked|unusable|inaccessible|emergency|fever|hospitalized|medical|chutti|chhutti|sutti|sutivar|suttiwar|nahi\s+yenar|yenar\s+nahit|nahi\s+aayenge|nahi\s+aa\s+rahe|nahit|nahiye|band\s+aahe|band\s+aahet|band\s+ahe|band\s+hai|kharab|chalat\s+nahi|kaam\s+nahi|aajari|bimar)\b/i;

const FULL_DAY_PATTERN =
  /\b(?:today|all\s+day|full\s+day|whole\s+day|entire\s+day|all\s+(?:3|three)\s+periods?|all\s+periods?|all\s+slots?|poora\s+din|pura\s+din|purn\s+divas|divasbhar|sagle\s+lectures?|sarva\s+lectures?|aajcha|aajche|aaj\s+ke|aaj)\b/i;

const PURE_FILLER_TOKENS = new Set([
  "also",
  "too",
  "as",
  "well",
  "and",
  "both",
  "plus",
  "even",
  "sir",
  "maam",
  "ma'am",
  "madam",
  "tai",
  "prof",
  "dr",
  "mr",
  "mrs",
  "ms",
  "room",
  "no",
  "classroom",
  "hall",
  "the",
  "a",
  "an",
  "is",
  "are",
  "be",
  "will",
  "please",
  "for",
  "at",
  "in",
  "on",
  "by",
  "of",
  "to",
  "from",
]);

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function normalizeLabCompact(value: string): string {
  return normalizeText(value).replace(/\blab\s*(\d+)\b/g, "lab $1");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sortAndDedupePeriods(periods: Period[]): Period[] {
  const unique = new Set<Period>(periods);
  return [...unique].sort(
    (a, b) => (PERIOD_INDEX.get(a) ?? 99) - (PERIOD_INDEX.get(b) ?? 99)
  );
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

function buildSummary(
  entityName: string,
  affectedPeriods: Period[]
): string {
  return `${entityName} unavailable (${affectedPeriods.join(", ")})`;
}

function buildAmbiguous(
  question: string,
  parserMode: ParserMode = "local-fallback"
): ParseResult {
  return {
    status: "ambiguous",
    parserMode,
    clarificationQuestion: question,
  };
}

function formatValidOptions(
  knownTeachers: string[],
  knownRooms: string[]
): string {
  return `Teachers: ${knownTeachers.join(", ")}. Rooms/Labs: ${knownRooms.join(", ")}. Periods: ${PERIODS.join(", ")}.`;
}

export function deriveKnownResources(): {
  knownTeachers: string[];
  knownRooms: string[];
} {
  const teacherSet = new Set<string>();
  const roomSet = new Set<string>();

  for (const slot of INITIAL_TIMETABLE) {
    teacherSet.add(slot.faculty);
    roomSet.add(slot.room);
  }
  for (const teacher of Object.keys(FREE_TEACHERS)) {
    teacherSet.add(teacher);
  }
  for (const room of Object.keys(FREE_ROOMS)) {
    roomSet.add(room);
  }
  for (const room of Object.keys(ROOM_METADATA)) {
    roomSet.add(room);
  }

  return {
    knownTeachers: [...teacherSet],
    knownRooms: [...roomSet],
  };
}

export function getKnownEntityType(
  entityName: string,
  knownTeachers: string[],
  knownRooms: string[]
): { entityType: DisruptionEntityType; entityName: string } | null {
  if (typeof entityName !== "string") return null;
  const normalized = normalizeText(entityName);
  if (!normalized) return null;

  for (const teacher of knownTeachers) {
    if (normalizeText(teacher) === normalized) {
      return { entityType: "teacher", entityName: teacher };
    }
  }

  const normalizedRoom = normalizeLabCompact(entityName);
  for (const room of knownRooms) {
    if (normalizeLabCompact(room) === normalizedRoom) {
      const meta = ROOM_METADATA[room];
      const freeInfo = FREE_ROOMS[room];
      const isLab =
        typeof meta?.isLab === "boolean"
          ? meta.isLab
          : typeof freeInfo?.isLab === "boolean"
            ? freeInfo.isLab
            : /\blab\b/i.test(room);
      return { entityType: isLab ? "lab" : "room", entityName: room };
    }
  }

  return null;
}

export function validateGeminiPayload(
  raw: unknown,
  rawMessage: string,
  knownTeachers: string[],
  knownRooms: string[]
): ParseResult | null {
  if (!isPlainObject(raw)) return null;
  if (raw.status !== "parsed" && raw.status !== "ambiguous") return null;

  if (raw.status === "ambiguous") {
    if (typeof raw.clarificationQuestion !== "string") return null;
    const question = raw.clarificationQuestion.trim();
    if (!question) return null;
    return {
      status: "ambiguous",
      parserMode: "gemini",
      clarificationQuestion: question,
    };
  }

  if (!Array.isArray(raw.disruptions) || raw.disruptions.length === 0) {
    return null;
  }

  const merged = new Map<
    string,
    {
      entityType: DisruptionEntityType;
      entityName: string;
      periods: Period[];
      summary?: string;
    }
  >();

  for (const item of raw.disruptions) {
    if (!isPlainObject(item)) return null;
    if (typeof item.entityName !== "string") return null;
    if (
      typeof item.entityType !== "string" ||
      !VALID_ENTITY_TYPES.has(item.entityType as DisruptionEntityType)
    ) {
      return null;
    }

    const resolved = getKnownEntityType(
      item.entityName,
      knownTeachers,
      knownRooms
    );
    if (!resolved) return null;
    if (resolved.entityType !== item.entityType) return null;

    if (
      !Array.isArray(item.affectedPeriods) ||
      item.affectedPeriods.length === 0
    ) {
      return null;
    }

    const periods: Period[] = [];
    for (const p of item.affectedPeriods) {
      if (typeof p !== "string" || !VALID_PERIODS.has(p)) {
        return null;
      }
      periods.push(p as Period);
    }

    if (item.summary !== undefined && typeof item.summary !== "string") {
      return null;
    }
    const cleanSummary =
      typeof item.summary === "string" && item.summary.trim().length > 0
        ? item.summary.trim()
        : undefined;

    const key = `${resolved.entityType}:${resolved.entityName}`;
    const existing = merged.get(key);
    if (existing) {
      existing.periods.push(...periods);
      existing.summary = undefined;
    } else {
      merged.set(key, {
        entityType: resolved.entityType,
        entityName: resolved.entityName,
        periods: [...periods],
        summary: cleanSummary,
      });
    }
  }

  const disruptions: ParsedDisruption[] = [...merged.values()].map((entry) => {
    const orderedPeriods = sortAndDedupePeriods(entry.periods);
    return {
      entityType: entry.entityType,
      entityName: entry.entityName,
      affectedPeriods: orderedPeriods,
      rawMessage,
      summary:
        entry.summary ?? buildSummary(entry.entityName, orderedPeriods),
    };
  });

  return {
    status: "parsed",
    parserMode: "gemini",
    disruptions,
  };
}

function isRecoveryOrNegation(message: string): boolean {
  for (const pattern of RECOVERY_OR_NEGATION_PATTERNS) {
    if (pattern.test(message)) return true;
  }

  const workingRegex = new RegExp(POSITIVE_WORKING_PATTERN.source, "gi");
  let match: RegExpExecArray | null;
  while ((match = workingRegex.exec(message)) !== null) {
    const prefix = message.slice(0, match.index);
    if (!NEGATED_WORKING_BEFORE_PATTERN.test(prefix)) {
      return true;
    }
  }

  return false;
}

function preprocessMessage(raw: string): string {
  return raw
    .replace(/[–—]/g, "-")
    .replace(/\bbetween\s+(\d{1,2}(?::\d{2})?(?:\s*(?:am|pm))?)\s+and\s+(\d{1,2}(?::\d{2})?(?:\s*(?:am|pm))?)\b/gi, "between $1 to $2")
    .replace(/\b(\d{1,2})\s*(?:o['’]?clock|hrs?\.?)\b/gi, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function splitClauses(preprocessed: string): string[] {
  return preprocessed
    .split(/\s*(?:;|,|&|\band\b|\balso\b|\bplus\b|\bas\s+well\s+as\b)\s*/i)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

interface TimeExtraction {
  periods: Period[];
  hasExplicitTime: boolean;
  hasFullDay: boolean;
  hasOutOfRangeTime: boolean;
  remainder: string;
}

const TIME_RULES: ReadonlyArray<{ pattern: RegExp; periods: Period[] }> = [
  // Multi-slot explicit ranges (check longest / most specific first)
  {
    pattern:
      /\b(?:from\s+|between\s+|at\s+|for\s+)?10(?::00)?\s*(?:am)?\s*(?:-|to|se|te)\s*(?:1|13)(?::00)?\s*(?:pm)?\b/gi,
    periods: ["10-11", "11-12", "12-1"],
  },
  {
    pattern:
      /\b(?:from\s+|between\s+|at\s+|for\s+)?10(?::00)?\s*(?:am)?\s*(?:-|to|se|te)\s*12(?::00)?\s*(?:pm)?\b/gi,
    periods: ["10-11", "11-12"],
  },
  {
    pattern:
      /\b(?:from\s+|between\s+|at\s+|for\s+)?11(?::00)?\s*(?:am)?\s*(?:-|to|se|te)\s*(?:1|13)(?::00)?\s*(?:pm)?\b/gi,
    periods: ["11-12", "12-1"],
  },
  // Single-slot explicit ranges
  {
    pattern:
      /\b(?:from\s+|between\s+|at\s+|for\s+)?10(?::00)?\s*(?:am)?\s*(?:-|to|se|te)\s*11(?::00)?\s*(?:am)?\b/gi,
    periods: ["10-11"],
  },
  {
    pattern:
      /\b(?:from\s+|between\s+|at\s+|for\s+)?11(?::00)?\s*(?:am)?\s*(?:-|to|se|te)\s*12(?::00)?\s*(?:pm)?\b/gi,
    periods: ["11-12"],
  },
  {
    pattern:
      /\b(?:from\s+|between\s+|at\s+|for\s+)?12(?::00)?\s*(?:pm)?\s*(?:-|to|se|te)\s*(?:1|13)(?::00)?\s*(?:pm)?\b/gi,
    periods: ["12-1"],
  },
  // Open-ended phrases
  {
    pattern:
      /\b(?:after|post|from|since)\s+10(?::00)?\s*(?:am)?(?:\s+onwards?)?\b|\b10(?::00)?\s*(?:am)?\s+onwards?\b/gi,
    periods: ["10-11", "11-12", "12-1"],
  },
  {
    pattern:
      /\b(?:after|post|from|since)\s+11(?::00)?\s*(?:am)?(?:\s+onwards?)?\b|\b11(?::00)?\s*(?:am)?\s+(?:onwards?|baje\s+ke\s+baad|ke\s+baad|nantar|vajlyanantar|pasun)\b|\bakra\s+nantar\b/gi,
    periods: ["11-12", "12-1"],
  },
  {
    pattern:
      /\b(?:after|post|from|since)\s+12(?::00)?\s*(?:pm)?(?:\s+onwards?)?\b|\b12(?::00)?\s*(?:pm)?\s+(?:onwards?|baje\s+ke\s+baad|ke\s+baad|nantar|vajlyanantar|pasun)\b/gi,
    periods: ["12-1"],
  },
  {
    pattern:
      /\b(?:before|till|until|up\s*to|upto)\s+11(?::00)?\s*(?:am)?\b|\b11(?::00)?\s*(?:am)?\s+(?:(?:baje\s+)?se\s+pehle|adhi)\b/gi,
    periods: ["10-11"],
  },
  {
    pattern:
      /\b(?:before|till|until|up\s*to|upto)\s+12(?::00)?\s*(?:pm)?\b|\b12(?::00)?\s*(?:pm)?\s+(?:(?:baje\s+)?se\s+pehle|adhi)\b/gi,
    periods: ["10-11", "11-12"],
  },
  {
    pattern:
      /\b(?:before|till|until|up\s*to|upto)\s+(?:1|13)(?::00)?\s*(?:pm)?\b/gi,
    periods: ["10-11", "11-12", "12-1"],
  },
  // Ordinal / named lecture phrases (Hinglish & Minglish)
  {
    pattern: /\b(?:pehla|pahila)(?:\s+lecture)?\b/gi,
    periods: ["10-11"],
  },
  {
    pattern: /\bdusra(?:\s+lecture)?\b/gi,
    periods: ["11-12"],
  },
  {
    pattern: /\b(?:tisra|shevatcha)(?:\s+lecture)?\b|\blast\s+lecture\b/gi,
    periods: ["12-1"],
  },
  // Single-hour references ("at 10", "at 11", "at 12")
  {
    pattern: /\b(?:at|for|in)\s+10(?::00)?\s*(?:am)?\b/gi,
    periods: ["10-11"],
  },
  {
    pattern: /\b(?:at|for|in)\s+11(?::00)?\s*(?:am)?\b/gi,
    periods: ["11-12"],
  },
  {
    pattern: /\b(?:at|for|in)\s+12(?::00)?\s*(?:pm)?\b/gi,
    periods: ["12-1"],
  },
];

const OUT_OF_RANGE_TIME_PATTERNS: RegExp[] = [
  /\b\d{1,2}(?::\d{2})?\s*(?:-|to|se|te)\s*\d{1,2}(?::\d{2})?\b/i,
  /\b(?:after|post|from|since|before|till|until|up\s*to|upto|at|around|by)\s+\d{1,2}(?::\d{2})?\b/i,
  /\b\d{1,2}(?::\d{2})?\s+onwards?\b/i,
  /\b\d{1,2}\s*(?:am|pm)\b/i,
  /\b\d{1,2}:\d{2}\b/i,
];

function extractTime(clause: string): TimeExtraction {
  let working = clause;
  const collected: Period[] = [];
  let hasExplicitTime = false;

  for (const rule of TIME_RULES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    working = working.replace(regex, () => {
      hasExplicitTime = true;
      collected.push(...rule.periods);
      return " ";
    });
  }

  let hasOutOfRangeTime = false;
  for (const pattern of OUT_OF_RANGE_TIME_PATTERNS) {
    if (pattern.test(working)) {
      hasOutOfRangeTime = true;
      break;
    }
  }

  let hasFullDay = false;
  const fullDayRegex = new RegExp(FULL_DAY_PATTERN.source, "gi");
  if (fullDayRegex.test(working)) {
    hasFullDay = true;
    working = working.replace(new RegExp(FULL_DAY_PATTERN.source, "gi"), " ");
  }

  const periods = hasExplicitTime
    ? sortAndDedupePeriods(collected)
    : hasFullDay
      ? [...ALL_PERIODS]
      : [];

  return {
    periods,
    hasExplicitTime,
    hasFullDay,
    hasOutOfRangeTime,
    remainder: working.replace(/\s+/g, " ").trim(),
  };
}

interface MatchedEntity {
  entityType: DisruptionEntityType;
  entityName: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchSingleTeacherWord(
  rawWord: string,
  knownTeachers: string[]
): string | null {
  const cleaned = rawWord.replace(/^[^a-z]+|[^a-z'-]+$/gi, "").toLowerCase();
  if (!cleaned || HONORIFIC_WORDS.has(cleaned)) return null;

  for (const teacher of knownTeachers) {
    if (normalizeText(teacher) === cleaned) {
      return teacher;
    }
  }

  if (cleaned.length < 4 || FUZZY_STOPWORDS.has(cleaned)) return null;

  const candidates: string[] = [];
  for (const teacher of knownTeachers) {
    const teacherLower = normalizeText(teacher);
    if (teacherLower.length < 5) continue;
    if (teacherLower.length === 5 && cleaned[0] !== teacherLower[0]) continue;
    if (levenshtein(cleaned, teacherLower) === 1) {
      candidates.push(teacher);
    }
  }

  return candidates.length === 1 ? candidates[0] : null;
}

function extractEntitiesFromClause(
  clauseRemainder: string,
  knownTeachers: string[],
  knownRooms: string[]
): {
  entities: MatchedEntity[];
  hasUnknownEntity: boolean;
  remainderAfterEntities: string;
} {
  let working = clauseRemainder;
  const foundMap = new Map<string, MatchedEntity>();
  let hasUnknownEntity = false;

  const addEntity = (entity: MatchedEntity) => {
    const key = `${entity.entityType}:${entity.entityName}`;
    if (!foundMap.has(key)) foundMap.set(key, entity);
  };

  // 0. Expand Hinglish/Minglish "all/both labs" phrases to known labs
  const allLabsRegex = /\b(?:sarva|sagle|sab|saare|donhi)\s+labs?\b/gi;
  if (allLabsRegex.test(working)) {
    for (const room of knownRooms) {
      const resolved = getKnownEntityType(room, knownTeachers, knownRooms);
      if (resolved?.entityType === "lab") {
        addEntity(resolved);
      }
    }
    working = working.replace(
      /\b(?:sarva|sagle|sab|saare|donhi)\s+labs?\b/gi,
      " "
    );
  }

  // 1. Match known rooms/labs (with optional "room"/"no." prefix, compact "lab2", or "lab ek/don/do")
  for (const room of knownRooms) {
    const resolved = getKnownEntityType(room, knownTeachers, knownRooms);
    if (!resolved) continue;

    const labMatch = /^lab\s+(\d+)$/i.exec(room);
    if (labMatch) {
      const numPattern =
        labMatch[1] === "1"
          ? "(?:1|ek)"
          : labMatch[1] === "2"
            ? "(?:2|don|do)"
            : escapeRegExp(labMatch[1]);
      const regex = new RegExp(`\\blab\\s*${numPattern}\\b`, "gi");
      if (regex.test(working)) {
        addEntity(resolved);
        working = working.replace(
          new RegExp(`\\blab\\s*${numPattern}\\b`, "gi"),
          " "
        );
      }
    } else if (/^\d+$/.test(room)) {
      const regex = new RegExp(
        `\\b(?:(?:room|classroom|hall)\\s*(?:no\\.?\\s*)?)?${escapeRegExp(room)}\\b`,
        "gi"
      );
      if (regex.test(working)) {
        addEntity(resolved);
        working = working.replace(
          new RegExp(
            `\\b(?:(?:room|classroom|hall)\\s*(?:no\\.?\\s*)?)?${escapeRegExp(room)}\\b`,
            "gi"
          ),
          " "
        );
      }
    } else {
      const regex = new RegExp(`\\b${escapeRegExp(room)}\\b`, "gi");
      if (regex.test(working)) {
        addEntity(resolved);
        working = working.replace(
          new RegExp(`\\b${escapeRegExp(room)}\\b`, "gi"),
          " "
        );
      }
    }
  }

  // 2. Detect unknown labs/rooms left after consuming known rooms
  const unknownRoomPatterns = [
    /\blab\s*\d+[a-z]?\b/i,
    /\blab\s+[a-z]\b/i,
    /\b(?:room|classroom|hall)\s*(?:no\.?\s*)?\d+[a-z]?\b/i,
    /\b\d{3}\b/,
  ];
  for (const pattern of unknownRoomPatterns) {
    if (pattern.test(working)) {
      hasUnknownEntity = true;
      break;
    }
  }

  // 3. Detect explicit honorific + name pairs (e.g. "Sharma sir", "Prof Ghost")
  const leadingHonorificRegex =
    /\b(?:prof|dr|mr|mrs|ms)\.?\s+([a-z][a-z'-]*)\b/gi;
  let honorificMatch: RegExpExecArray | null;
  const leadingReplacements: Array<{ full: string }> = [];
  while ((honorificMatch = leadingHonorificRegex.exec(working)) !== null) {
    const candidate = honorificMatch[1];
    const matchedTeacher = matchSingleTeacherWord(candidate, knownTeachers);
    if (matchedTeacher) {
      addEntity({ entityType: "teacher", entityName: matchedTeacher });
      leadingReplacements.push({ full: honorificMatch[0] });
    } else {
      hasUnknownEntity = true;
    }
  }
  for (const rep of leadingReplacements) {
    working = working.replace(rep.full, " ");
  }

  const trailingHonorificRegex =
    /\b([a-z][a-z'-]*)\s+(?:sir|ma['’]?am|maam|madam|tai)\b/gi;
  const trailingReplacements: Array<{ full: string }> = [];
  while ((honorificMatch = trailingHonorificRegex.exec(working)) !== null) {
    const candidate = honorificMatch[1];
    const matchedTeacher = matchSingleTeacherWord(candidate, knownTeachers);
    if (matchedTeacher) {
      addEntity({ entityType: "teacher", entityName: matchedTeacher });
      trailingReplacements.push({ full: honorificMatch[0] });
    } else {
      hasUnknownEntity = true;
    }
  }
  for (const rep of trailingReplacements) {
    working = working.replace(rep.full, " ");
  }

  // 4. Match exact known teacher names anywhere in remaining text
  for (const teacher of knownTeachers) {
    const regex = new RegExp(`\\b${escapeRegExp(teacher)}(?:['’]s)?\\b`, "gi");
    if (regex.test(working)) {
      addEntity({ entityType: "teacher", entityName: teacher });
      working = working.replace(
        new RegExp(`\\b${escapeRegExp(teacher)}(?:['’]s)?\\b`, "gi"),
        " "
      );
    }
  }

  // 5. Match minor 1-char typos for teacher surnames (length >= 5)
  const tokenRegex = /\b[a-zA-Z]{4,}\b/g;
  const fuzzyReplacements: string[] = [];
  let tokenMatch: RegExpExecArray | null;
  while ((tokenMatch = tokenRegex.exec(working)) !== null) {
    const word = tokenMatch[0];
    const fuzzyTeacher = matchSingleTeacherWord(word, knownTeachers);
    if (fuzzyTeacher) {
      addEntity({ entityType: "teacher", entityName: fuzzyTeacher });
      fuzzyReplacements.push(word);
    }
  }
  for (const word of fuzzyReplacements) {
    working = working.replace(new RegExp(`\\b${escapeRegExp(word)}\\b`, "i"), " ");
  }

  return {
    entities: [...foundMap.values()],
    hasUnknownEntity,
    remainderAfterEntities: working.replace(/\s+/g, " ").trim(),
  };
}

interface ParsedClause {
  raw: string;
  entities: MatchedEntity[];
  periods: Period[];
  hasCue: boolean;
  hasExplicitTime: boolean;
  hasFullDay: boolean;
  hasOutOfRangeTime: boolean;
  hasUnknownEntity: boolean;
  hasPlaceholder: boolean;
  isPureEntityList: boolean;
  isPureTimeOnly: boolean;
}

function stripPunctuationTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/^'+|'+$/g, ""))
    .filter((t) => t.length > 0);
}

function analyzeClause(
  clause: string,
  knownTeachers: string[],
  knownRooms: string[]
): ParsedClause {
  const hasPlaceholder = GENERIC_PLACEHOLDER_PATTERNS.some((pattern) =>
    pattern.test(clause)
  );
  const timeInfo = extractTime(clause);
  const entityInfo = extractEntitiesFromClause(
    timeInfo.remainder,
    knownTeachers,
    knownRooms
  );
  const hasCue = UNAVAILABILITY_CUE_PATTERN.test(timeInfo.remainder);

  const leftoverTokens = stripPunctuationTokens(
    entityInfo.remainderAfterEntities
  );
  const hasOnlyFillers = leftoverTokens.every((tok) =>
    PURE_FILLER_TOKENS.has(tok)
  );

  const isPureEntityList =
    entityInfo.entities.length > 0 &&
    !hasCue &&
    !timeInfo.hasExplicitTime &&
    !timeInfo.hasFullDay &&
    !timeInfo.hasOutOfRangeTime &&
    !entityInfo.hasUnknownEntity &&
    !hasPlaceholder &&
    hasOnlyFillers;

  const isPureTimeOnly =
    entityInfo.entities.length === 0 &&
    !hasCue &&
    (timeInfo.hasExplicitTime || timeInfo.hasFullDay) &&
    !timeInfo.hasOutOfRangeTime &&
    !entityInfo.hasUnknownEntity &&
    !hasPlaceholder &&
    hasOnlyFillers;

  return {
    raw: clause,
    entities: entityInfo.entities,
    periods: timeInfo.periods,
    hasCue,
    hasExplicitTime: timeInfo.hasExplicitTime,
    hasFullDay: timeInfo.hasFullDay,
    hasOutOfRangeTime: timeInfo.hasOutOfRangeTime,
    hasUnknownEntity: entityInfo.hasUnknownEntity,
    hasPlaceholder,
    isPureEntityList,
    isPureTimeOnly,
  };
}

export function parseDisruptionFallback(
  message: string,
  knownTeachers: string[],
  knownRooms: string[]
): ParseResult {
  const validOptions = formatValidOptions(knownTeachers, knownRooms);

  if (typeof message !== "string") {
    return buildAmbiguous(
      `Please specify which teacher, room, or lab is unavailable and for which period(s). ${validOptions}`
    );
  }

  const trimmed = message.trim();
  if (!trimmed) {
    return buildAmbiguous(
      `Please specify which teacher, room, or lab is unavailable and for which period(s). ${validOptions}`
    );
  }

  if (PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return buildAmbiguous(
      `I can only parse timetable disruption updates. Please specify a known teacher, room, or lab and affected period(s). ${validOptions}`
    );
  }

  if (isRecoveryOrNegation(trimmed)) {
    return buildAmbiguous(
      `This sounds like a recovery or cancellation of an earlier disruption, not a new outage. Should I keep the current timetable unchanged, or specify a new disruption? ${validOptions}`
    );
  }

  if (
    UNCERTAINTY_OR_QUESTION_PATTERNS.some((pattern) => pattern.test(trimmed))
  ) {
    return buildAmbiguous(
      `Please confirm which exact teacher, room, or lab is unavailable and for which period(s). ${validOptions}`
    );
  }

  if (mentionsOtherDay(trimmed)) {
    return buildAmbiguous(OTHER_DAY_CLARIFICATION);
  }

  const preprocessed = preprocessMessage(trimmed);
  const rawClauses = splitClauses(preprocessed);
  if (rawClauses.length === 0) {
    return buildAmbiguous(
      `Please specify which teacher, room, or lab is unavailable and for which period(s). ${validOptions}`
    );
  }

  const clauses = rawClauses.map((clause) =>
    analyzeClause(clause, knownTeachers, knownRooms)
  );

  // Immediately reject any clause with unknown entity, placeholder, or out-of-range time.
  for (const clause of clauses) {
    if (clause.hasUnknownEntity) {
      return buildAmbiguous(
        `I could not recognize one of the teachers, rooms, or labs in "${trimmed}". ${validOptions}`
      );
    }
    if (clause.hasPlaceholder) {
      return buildAmbiguous(
        `Please name the exact teacher, room, or lab that is unavailable. ${validOptions}`
      );
    }
    if (clause.hasOutOfRangeTime) {
      return buildAmbiguous(
        `One of the times mentioned is outside today's valid periods (${PERIODS.join(", ")}). Please specify one or more valid periods.`
      );
    }
  }

  // Merge time-only trailing fragments into the immediately preceding clause
  // (e.g., "Patil is on leave at 10-11 and 12-1").
  const compactClauses: ParsedClause[] = [];
  for (const clause of clauses) {
    if (clause.isPureTimeOnly) {
      if (compactClauses.length === 0) {
        return buildAmbiguous(
          `Which teacher, room, or lab is unavailable during ${clause.periods.join(", ")}? ${validOptions}`
        );
      }
      const prev = compactClauses[compactClauses.length - 1];
      prev.periods = sortAndDedupePeriods([...prev.periods, ...clause.periods]);
      prev.hasExplicitTime = prev.hasExplicitTime || clause.hasExplicitTime;
      prev.hasFullDay = prev.hasFullDay || clause.hasFullDay;
      continue;
    }
    compactClauses.push({ ...clause, periods: [...clause.periods] });
  }

  // Resolve shared predicates/times for pure-entity list fragments
  // (e.g., "Patil and Joshi are on leave after 11" -> forward-inherit from Joshi's clause).
  // Fall back to backward inheritance only when no following cue clause exists
  // (e.g., "Patil is on leave after 11, Kulkarni too").
  for (let i = 0; i < compactClauses.length; i += 1) {
    const clause = compactClauses[i];
    if (!clause.isPureEntityList) continue;

    let donor: ParsedClause | undefined;
    for (let j = i + 1; j < compactClauses.length; j += 1) {
      if (compactClauses[j].hasCue) {
        donor = compactClauses[j];
        break;
      }
      if (!compactClauses[j].isPureEntityList) break;
    }

    if (!donor) {
      for (let j = i - 1; j >= 0; j -= 1) {
        if (compactClauses[j].hasCue) {
          donor = compactClauses[j];
          break;
        }
      }
    }

    if (!donor) {
      return buildAmbiguous(
        `Please state what happened to ${clause.entities.map((e) => e.entityName).join(", ")} and for which period(s) (${PERIODS.join(", ")}).`
      );
    }

    clause.hasCue = true;
    clause.periods = [...donor.periods];
    clause.hasExplicitTime = donor.hasExplicitTime;
    clause.hasFullDay = donor.hasFullDay;
    clause.isPureEntityList = false;
  }

  // Validate every clause strictly (all-or-nothing rule).
  const merged = new Map<
    string,
    {
      entityType: DisruptionEntityType;
      entityName: string;
      periods: Period[];
    }
  >();

  for (const clause of compactClauses) {
    if (clause.entities.length === 0) {
      return buildAmbiguous(
        `I could not clearly understand "${clause.raw}". Please specify a known teacher, room, or lab and affected period(s). ${validOptions}`
      );
    }

    if (!clause.hasCue) {
      return buildAmbiguous(
        `Please confirm whether ${clause.entities.map((e) => e.entityName).join(", ")} is unavailable and for which period(s) (${PERIODS.join(", ")}).`
      );
    }

    for (const entity of clause.entities) {
      let periods: Period[];
      if (clause.periods.length > 0) {
        periods = sortAndDedupePeriods(clause.periods);
      } else if (entity.entityType === "teacher") {
        // Never guess time for teachers.
        return buildAmbiguous(
          `Which periods is ${entity.entityName} unavailable? Please specify ${PERIODS.join(", ")}, or all day.`
        );
      } else {
        // Room or lab with no time given defaults to all day.
        periods = [...ALL_PERIODS];
      }

      const key = `${entity.entityType}:${entity.entityName}`;
      const existing = merged.get(key);
      if (existing) {
        existing.periods.push(...periods);
      } else {
        merged.set(key, {
          entityType: entity.entityType,
          entityName: entity.entityName,
          periods: [...periods],
        });
      }
    }
  }

  if (merged.size === 0) {
    return buildAmbiguous(
      `I could not identify a valid disruption in "${trimmed}". ${validOptions}`
    );
  }

  const disruptions: ParsedDisruption[] = [...merged.values()].map((entry) => {
    const orderedPeriods = sortAndDedupePeriods(entry.periods);
    return {
      entityType: entry.entityType,
      entityName: entry.entityName,
      affectedPeriods: orderedPeriods,
      rawMessage: trimmed,
      summary: buildSummary(entry.entityName, orderedPeriods),
    };
  });

  return {
    status: "parsed",
    parserMode: "local-fallback",
    disruptions,
  };
}

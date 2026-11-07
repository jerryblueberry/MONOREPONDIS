const PROFICIENCY = {
  basic: 'basic',
  beginner: 'basic',
  elementary: 'basic',
  conversational: 'conversational',
  intermediate: 'conversational',
  fluent: 'fluent',
  advanced: 'fluent',
  professional: 'fluent',
  native: 'native',
  bilingual: 'native',
};

const unwrap = (value) => {
  if (value && typeof value === 'object' && !Array.isArray(value) && 'value' in value) {
    return value.value;
  }
  return value;
};

const asList = (value) => {
  const raw = unwrap(value);
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    return raw.split(/[,;\n]/).map((item) => item.trim()).filter(Boolean);
  }
  return [];
};

const plainText = (value) => String(value || '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const MONTHS = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  sept: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const localDate = (year, monthIndex, day) => {
  const date = new Date(year, monthIndex, day);
  return Number.isNaN(date.getTime()) ? null : date;
};

// OCR dates are dd/mm/yyyy, "Jan 2022", "2020", or "02/2020". "Present" means the role is current.
const parseCvDate = (value) => {
  const text = String(unwrap(value) || '').trim();
  if (!text || /^(present|current|ongoing|now)$/i.test(text)) return null;

  const dmy = text.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{2,4})$/);
  if (dmy) {
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    return localDate(year, Number(dmy[2]) - 1, Number(dmy[1]));
  }

  const monthYear = text.match(/^([A-Za-z]{3,9})\.?\s+(\d{4})$/);
  if (monthYear) {
    const month = MONTHS[monthYear[1].toLowerCase()];
    if (month === undefined) return null;
    return localDate(Number(monthYear[2]), month, 1);
  }

  if (/^\d{4}$/.test(text)) return localDate(Number(text), 0, 1);

  const monthSlashYear = text.match(/^(\d{1,2})[/-](\d{4})$/);
  if (monthSlashYear) {
    return localDate(Number(monthSlashYear[2]), Number(monthSlashYear[1]) - 1, 1);
  }

  return null;
};

const proficiencyOf = (value) => {
  const key = String(unwrap(value) || '').trim().toLowerCase();
  return PROFICIENCY[key] || 'fluent';
};

const languageName = (entry) => {
  if (typeof entry === 'string') return entry.trim();
  if (!entry || typeof entry !== 'object') return '';
  return String(unwrap(entry.language || entry.name || entry.language_name) || '').trim();
};

const collectFields = (response) => {
  const fields = response?.fields && typeof response.fields === 'object' ? response.fields : {};
  const internal = response?.extras?.fields_internal && typeof response.extras.fields_internal === 'object'
    ? response.extras.fields_internal
    : {};
  return { ...internal, ...fields };
};

const SKILL_LIMIT = 10;
const LANGUAGE_LIMIT = 7;

const isSkillLabel = (name) => {
  if (name.length < 2 || name.length > 50) return false;
  const open = (name.match(/\(/g) || []).length;
  const close = (name.match(/\)/g) || []).length;
  if (open !== close) return false;
  if (/[,:;]$/.test(name) || /^[,:;)]/.test(name)) return false;
  if (/\b(and|or|with|for|of|to|the|a|an|&)$/i.test(name)) return false;
  const words = name.split(/\s+/);
  if (words.length > 4) return false;
  if (words.length >= 3 && name[0] === name[0].toLowerCase()) return false;
  return true;
};

const mapSkills = (fields) => {
  const seen = new Set();
  const skills = [];
  asList(fields.skills || fields.skillTags || fields.skill_tags).forEach((entry) => {
    const name = (typeof entry === 'string'
      ? entry
      : String(unwrap(entry?.name || entry?.skill || entry) || '')
    ).replace(/\s+/g, ' ').trim();
    const key = name.toLowerCase();
    if (!isSkillLabel(name) || seen.has(key) || skills.length >= SKILL_LIMIT) return;
    seen.add(key);
    skills.push(name);
  });
  return skills;
};

const mapLanguages = (fields) => {
  const seen = new Set();
  const languages = [];
  asList(fields.languages || fields.language).forEach((entry) => {
    const rawName = languageName(entry).replace(/[^A-Za-z\s'-]/g, '').replace(/\s+/g, ' ').trim();
    if (rawName.length < 2 || rawName.length > 30 || rawName.split(/\s+/).length > 3) return;
    const name = rawName.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
    const key = name.toLowerCase();
    if (seen.has(key) || languages.length >= LANGUAGE_LIMIT) return;
    seen.add(key);
    const proficiency = typeof entry === 'object'
      ? proficiencyOf(entry.proficiency || entry.level)
      : 'fluent';
    languages.push({
      language: { language: name },
      proficiency,
    });
  });
  return languages;
};

const escapeHtml = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

const toParagraphs = (text) => {
  const parts = String(text || '')
    .split(/\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return '';
  return parts.map((part) => `<p>${escapeHtml(part)}</p>`).join('');
};

const flowBlocks = (blocks) => {
  const merged = [];
  blocks.forEach((block) => {
    const text = plainText(block).replace(/\s+/g, ' ').trim();
    if (!text) return;
    const previous = merged[merged.length - 1];
    if (previous && !/[.!?]$/.test(previous)) {
      merged[merged.length - 1] = `${previous} ${text}`.replace(/\s+/g, ' ');
      return;
    }
    merged.push(text);
  });
  return merged;
};

const mapSummary = (fields) => {
  const raw = String(
    unwrap(fields.professional_summary || fields.professionalSummary || fields.summary || fields.biography) || ''
  ).trim();
  if (!raw) return '';
  const blocks = /<p[\s>]/i.test(raw)
    ? (raw.match(/<p[^>]*>[\s\S]*?<\/p>/gi) || [raw])
    : raw.split(/\n+/);
  let paragraphs = flowBlocks(blocks);
  const text = paragraphs.join(' ');
  if (text.length > 1500) {
    paragraphs = [text.slice(0, 1500).trim()];
  }
  return paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('');
};

const listItemsFromHtml = (html) => {
  const items = [];
  const pattern = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  let match = pattern.exec(html);
  while (match) {
    items.push(match[1]);
    match = pattern.exec(html);
  }
  return flowBlocks(items.length ? items : [html]);
};

const jobDescription = (entry) => {
  const raw = unwrap(entry.description ?? entry.highlights);
  if (typeof raw === 'string' && /<li[\s>]/i.test(raw)) {
    const items = [];
    let length = 0;
    listItemsFromHtml(raw).forEach((item) => {
      if (length + item.length > 500) return;
      items.push(item);
      length += item.length + 1;
    });
    if (!items.length) return '';
    return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
  }
  const parts = Array.isArray(raw)
    ? raw.map((item) => String(unwrap(item) || '').trim())
    : String(raw || '').split(/\s*;\s*|\n+/);
  return toParagraphs(
    parts.map((item) => item.trim()).filter(Boolean).join('\n').slice(0, 500)
  );
};

const mapJobs = (fields) => asList(fields.work_experience || fields.workExperience || fields.jobs)
  .map((entry) => {
    if (!entry || typeof entry !== 'object') return null;
    const title = String(unwrap(entry.title || entry.position || entry.role) || '').trim();
    const company = String(unwrap(entry.company || entry.employer || entry.organisation || entry.organization) || '').trim();
    if (!title && !company) return null;
    const endRaw = String(unwrap(entry.end_date || entry.endDate) || '').trim();
    const endDate = parseCvDate(endRaw);
    const current = typeof entry.current === 'boolean'
      ? entry.current
      : (!endRaw || /^(present|current|ongoing|now)$/i.test(endRaw));
    return {
      title,
      company,
      location: '',
      startDate: parseCvDate(entry.start_date || entry.startDate),
      endDate: current ? null : endDate,
      current,
      currentlyWorking: current,
      description: jobDescription(entry),
    };
  })
  .filter(Boolean);

const hasLanguages = (profile) => (profile?.languages || []).some((lang) => {
  const name = typeof lang?.language === 'string' ? lang.language : lang?.language?.language;
  return Boolean(String(name || '').trim());
});

const hasJobs = (workHistory) => (workHistory?.jobs || []).some(
  (job) => String(job?.title || job?.position || '').trim() || String(job?.company || '').trim()
);

/**
 * Prefill only empty profile and job fields from a CV OCR response.
 * Hourly rate, references, availability, certifications, education, and health stay untouched.
 */
export function mapCvOcrToProfilePatch(response, state, options = {}) {
  const fields = collectFields(response);
  const profile = state?.profile || {};
  const patch = { profile: null, jobs: null, filled: [] };
  const replaceReturned = options.replaceSummaryAndExperience === true;

  if (replaceReturned || !hasLanguages(profile)) {
    const languages = mapLanguages(fields);
    if (languages.length) {
      patch.profile = { ...(patch.profile || {}), languages };
      patch.filled.push('languages');
    }
  }

  if (replaceReturned || !(profile.skillTags || []).length) {
    const skillTags = mapSkills(fields);
    if (skillTags.length) {
      patch.profile = { ...(patch.profile || {}), skillTags };
      patch.filled.push('skills');
    }
  }

  if (replaceReturned || !plainText(profile.biography)) {
    const biography = mapSummary(fields);
    if (biography) {
      patch.profile = { ...(patch.profile || {}), biography };
      patch.filled.push('summary');
    }
  }

  if (replaceReturned || !hasJobs(state?.workHistory)) {
    const jobs = mapJobs(fields);
    if (jobs.length) {
      patch.jobs = jobs;
      patch.filled.push('experience');
    }
  }

  return patch;
}

export function reflowSummaryHtml(raw) {
  return mapSummary({ professional_summary: raw || '' });
}

export function reflowJobDescriptionHtml(raw) {
  return jobDescription({ description: raw || '' });
}

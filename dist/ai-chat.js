import { cleanAnswer } from './ai-answer.mjs';

const byId = id => document.getElementById(id);
const form = byId('chat-form');
const question = byId('question');
const transcript = byId('transcript');
const scrollArea = byId('chat-scroll');
const historyPanel = byId('chat-history');
const historyList = byId('history-list');
const historyKey = 'zupotsu-ai-history-v1';
const activeKey = 'zupotsu-ai-active-history-v1';
const researchBrowserKey = 'zupotsu-ai-research-browser-v1';
const apiUrl = location.hostname === 'localhost' && location.port === '4174'
  ? 'http://localhost:4175/api/chat'
  : '/api/chat';

function loadChats() {
  try {
    const stored = JSON.parse(localStorage.getItem(historyKey) || '[]');
    return Array.isArray(stored) ? stored.filter(chat =>
      typeof chat?.id === 'string' && Array.isArray(chat.messages) &&
      chat.messages.length && chat.messages.every(message =>
        ['user', 'assistant'].includes(message?.role) && typeof message.content === 'string')) : [];
  } catch {
    return [];
  }
}

let chats = loadChats();
let activeId = null;
try { activeId = localStorage.getItem(activeKey) || null; } catch {}
let messages = chats.find(chat => chat.id === activeId)?.messages || [];
let pending = null;
let error = null;
let attachment = null;
let statusTimer;
let voiceDraft = null;
let voiceRecognition = null;
let voiceRestart;

function researchBrowserId() {
  try {
    const saved = localStorage.getItem(researchBrowserKey);
    if (saved) return saved;
    const id = crypto.randomUUID();
    localStorage.setItem(researchBrowserKey, id);
    return id;
  } catch {
    return null;
  }
}

function notify(text) {
  byId('status').textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { byId('status').textContent = ''; }, 3500);
}

function rememberSelection() {
  try { localStorage.setItem(activeKey, activeId || ''); } catch {}
}

function saveChat(id, turns) {
  const merged = new Map(chats.map(chat => [chat.id, chat]));
  for (const chat of loadChats()) merged.set(chat.id, chat);
  merged.set(id, { id, messages: turns, updatedAt: Date.now() });
  chats = [...merged.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 40);
  try {
    localStorage.setItem(historyKey, JSON.stringify(chats));
  } catch {
    notify('Browser storage is unavailable. This chat is saved for this tab only.');
  }
  if (historyPanel.open) renderHistory();
}

function renderHistory() {
  historyList.replaceChildren();
  if (!chats.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Your saved chats will appear here.';
    historyList.append(empty);
  }
  for (const chat of chats) {
    const item = document.createElement('button');
    item.className = 'history-item';
    item.type = 'button';
    item.dataset.chatId = chat.id;
    if (chat.id === activeId) item.setAttribute('aria-current', 'true');
    const label = document.createElement('strong');
    label.textContent = chat.messages.find(turn => turn.role === 'user')?.content || 'Untitled chat';
    const date = new Date(chat.updatedAt);
    item.append(label);
    if (Number.isFinite(+date)) {
      const time = document.createElement('time');
      time.dateTime = date.toISOString();
      time.textContent = date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      item.append(time);
    }
    historyList.append(item);
  }
}

const escapeHtml = text => String(text).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
function formatInline(text) {
  const tokens = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*/gi;
  let html = '';
  let end = 0;
  for (const match of text.matchAll(tokens)) {
    const [, label, url, code, bold] = match;
    html += escapeHtml(text.slice(end, match.index));
    if (url) html += `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
    else if (code) html += `<code>${escapeHtml(code)}</code>`;
    else html += `<strong>${escapeHtml(bold)}</strong>`;
    end = match.index + match[0].length;
  }
  return html + escapeHtml(text.slice(end));
}

function formatAnswer(text) {
  const blocks = [];
  let list = null;
  for (const input of text.split(/\r?\n/)) {
    const line = input.trim();
    const item = line.match(/^([-•*]|\d+[.)])\s+(.+)/);
    const listType = item ? (/^\d/.test(item[1]) ? 'ol' : 'ul') : null;
    if (list && list !== listType) blocks.push('</' + list + '>');
    if (listType && list !== listType) blocks.push('<' + listType + '>');
    list = listType;
    if (item) blocks.push('<li>' + formatInline(item[2]) + '</li>');
    else if (/^#{1,6}\s/.test(line)) blocks.push('<h2>' + formatInline(line.replace(/^#+\s+/, '')) + '</h2>');
    else if (line) blocks.push('<p>' + formatInline(line) + '</p>');
  }
  if (list) blocks.push('</' + list + '>');
  return blocks.join('');
}

const followUpFallbacks = {
  athlete: ['How can I shortlist athletes for my brand?', 'What should I look for in an athlete partnership?', 'Can you help me build an athlete campaign brief?'],
  activation: ['Can you suggest three fan activation ideas?', 'How can I measure fan engagement?', 'What should I include in a matchday plan?'],
  sponsorship: ['How can I compare sponsorship opportunities?', 'What should I include in a sponsorship brief?', 'Can you suggest ways to measure sponsorship ROI?'],
  general: ['Can you help me plan a sports sponsorship?', 'How can I find an athlete who fits my brand?', 'Can you suggest ideas for a fan activation?']
};

function suggestedQuestions(followUps, index) {
  const previous = messages.slice(0, index).findLast(turn => turn.role === 'user')?.content || '';
  const topic = /\bathlet\w*|\bambassadors?\b/i.test(previous) ? 'athlete'
    : /\bactivations?|\bfan engagement\b|\bmatchday\b/i.test(previous) ? 'activation'
    : /\bsponsor\w*|\bpartnerships?\b/i.test(previous) ? 'sponsorship' : 'general';
  const candidates = Array.isArray(followUps) ? followUps : [];
  const visitorQuestion = /^(?:how (?:can|should|do|could) (?:i|we)\b|what (?:can|should|could) (?:i|we)\b|(?:can|could|would) you\b)/i;
  const questions = new Map();
  for (const candidate of [...candidates, ...followUpFallbacks[topic]]) {
    if (typeof candidate !== 'string') continue;
    const prompt = candidate.trim();
    if (prompt.length > 140 || !prompt.endsWith('?') || !visitorQuestion.test(prompt)) continue;
    const key = prompt.toLowerCase();
    if (!questions.has(key)) questions.set(key, prompt);
    if (questions.size === 3) break;
  }
  return questions.values();
}

function renderMessage(turn, index) {
  const message = document.createElement(turn.role === 'assistant' ? 'article' : 'div');
  message.className = 'message message-' + turn.role;
  if (turn.role === 'user') {
    message.textContent = turn.content + (turn.attachment ? '\n📎 ' + turn.attachment.name : '');
    return message;
  }
  message.innerHTML = `
    <div class="answer-title"><img class="assistant-mark" src="nav-ai.webp" alt="" width="24" height="24"> Zupotsu AI</div>
    <div class="answer-content">${formatAnswer(cleanAnswer(turn.content))}</div>
    <div class="answer-actions" role="group" aria-label="Answer actions">
      <button type="button" data-action="rethink" aria-label="Rethink" title="Rethink">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M20 12a8 8 0 1 0-2.3 5.7"/></svg>
      </button>
      <button type="button" data-action="copy" aria-label="Copy" title="Copy">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>
      </button>
      <button type="button" data-action="useful" aria-pressed="false" aria-label="Useful" title="Useful">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h3Zm0 0 4-7a3 3 0 0 1 3 3v3h4a3 3 0 0 1 3 3.7l-1.5 5a3 3 0 0 1-3 2.3H7"/></svg>
      </button>
      <button type="button" data-action="unhelpful" aria-pressed="false" aria-label="Unhelpful" title="Unhelpful">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14V4H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h3Zm0 0 4 7a3 3 0 0 0 3-3v-3h4a3 3 0 0 0 3-3.7l-1.5-5a3 3 0 0 0-3-2.3H7"/></svg>
      </button>
    </div>`;
  message.dataset.turn = index;
  const links = document.createElement('div');
  links.className = 'followups';
  for (const prompt of suggestedQuestions(turn.followUps, index)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.prompt = prompt;
    const arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    button.append(prompt, arrow);
    links.append(button);
  }
  message.append(links);
  return message;
}

function appendActivity(animate = false) {
  const previous = transcript.querySelector('#chat-activity');
  previous?.remove();
  const busy = pending && pending.id === activeId;
  if (!busy && messages.at(-1)?.role !== 'user') return;
  const activity = document.createElement('div');
  activity.id = 'chat-activity';
  activity.className = busy ? 'message thinking' : 'message message-error';
  if (animate) activity.classList.add('is-new');
  if (busy) {
    activity.innerHTML = '<span class="thinking-dots" aria-hidden="true"><i></i><i></i><i></i></span><span>Preparing your answer…</span>';
  } else {
    const message = document.createElement('p');
    message.textContent = error?.id === activeId ? error.message : 'This message is awaiting an answer.';
    activity.append(message);
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'retry';
    retry.dataset.action = 'retry';
    retry.textContent = 'Try again';
    activity.append(retry);
  }
  transcript.append(activity);
}

function renderThread() {
  byId('welcome').hidden = Boolean(messages.length);
  transcript.hidden = !messages.length;
  transcript.replaceChildren(...messages.map(renderMessage));
  appendActivity();
  scrollArea.scrollTop = scrollArea.scrollHeight;
}

function updateComposer() {
  byId('send').disabled = Boolean(pending || voiceDraft) || !question.value.trim();
  form.classList.toggle('is-sending', Boolean(pending && pending.id === activeId));
}

function clearAttachment() {
  attachment = null;
  byId('attachment').hidden = true;
  byId('file-input').value = '';
}

function selectChat(chat) {
  cancelVoiceInput();
  activeId = chat?.id || null;
  messages = pending?.id === activeId ? pending.turns : (chat?.messages || []);
  rememberSelection();
  question.value = '';
  clearAttachment();
  renderThread();
  updateComposer();
  historyPanel.close();
}

async function ask(value, { retry = false, brief = null } = {}) {
  const content = value.trim().slice(0, question.maxLength);
  if (!content || pending || voiceDraft) return;
  if (!activeId) {
    activeId = crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
    rememberSelection();
  }
  if (!retry) {
    const message = { role: 'user', content };
    if (brief) message.attachment = brief;
    messages.push(message);
    question.value = '';
    clearAttachment();
    byId('welcome').hidden = true;
    transcript.hidden = false;
    const bubble = renderMessage(message, messages.length - 1);
    bubble.classList.add('is-new');
    transcript.append(bubble);
  }
  const { id, turns } = pending = { id: activeId, turns: messages };
  error = null;
  saveChat(id, turns);
  appendActivity(true);
  updateComposer();
  scrollArea.scrollTop = scrollArea.scrollHeight;
  try {
    const research = byId('research-toggle').getAttribute('aria-pressed') === 'true';
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: turns.slice(-8).map(turn => ({
          role: turn.role,
          content: turn.attachment ? turn.content + '\n\nReference brief:\n' + turn.attachment.text : turn.content
        })),
        options: {
          web: byId('web-toggle').getAttribute('aria-pressed') === 'true',
          research,
          researchBrowserId: research && turns.length === 1 && !turns[0].attachment ? researchBrowserId() : null
        }
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || typeof data.answer !== 'string' || !data.answer.trim()) {
      throw new Error(data.error || 'The chat service is unavailable right now.');
    }
    const reply = { role: 'assistant', content: cleanAnswer(data.answer), followUps: data.followUps };
    turns.push(reply);
    saveChat(id, turns);
    if (activeId === id) {
      const followReply = scrollArea.scrollHeight - scrollArea.scrollTop - scrollArea.clientHeight < 96;
      transcript.querySelector('#chat-activity')?.remove();
      const answer = renderMessage(reply, turns.length - 1);
      answer.classList.add('is-new');
      transcript.append(answer);
      if (followReply) scrollArea.scrollTo({
        top: scrollArea.scrollTop + answer.getBoundingClientRect().top - scrollArea.getBoundingClientRect().top - 18,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      });
    }
  } catch (failure) {
    error = { id, message: failure instanceof TypeError ? 'Connection lost. Please try again.' : failure.message };
  } finally {
    pending = null;
    appendActivity();
    updateComposer();
  }
}

byId('history-toggle').addEventListener('click', () => {
  renderHistory();
  historyPanel.showModal();
});
historyPanel.addEventListener('click', event => {
  if (event.target === historyPanel) historyPanel.close();
});
historyList.addEventListener('click', event => {
  const item = event.target.closest('[data-chat-id]');
  if (item) selectChat(chats.find(chat => chat.id === item.dataset.chatId));
});
for (const button of document.querySelectorAll('[data-new-chat]')) {
  button.addEventListener('click', () => selectChat(null));
}
window.addEventListener('storage', event => {
  if (event.key !== historyKey) return;
  chats = loadChats();
  const updatedChat = chats.find(chat => chat.id === activeId);
  if (updatedChat && pending?.id !== activeId && JSON.stringify(messages) !== JSON.stringify(updatedChat.messages)) {
    messages = updatedChat.messages;
    renderThread();
  }
  if (historyPanel.open) renderHistory();
});

form.addEventListener('submit', event => {
  event.preventDefault();
  ask(question.value, { brief: attachment });
});
question.addEventListener('input', updateComposer);
question.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing &&
      matchMedia('(pointer: fine)').matches) {
    event.preventDefault();
    form.requestSubmit();
  }
});
for (const toggle of document.querySelectorAll('.mode')) {
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-pressed', String(toggle.getAttribute('aria-pressed') !== 'true'));
  });
}
document.addEventListener('click', async event => {
  const prompt = event.target.closest('[data-prompt]');
  if (prompt) {
    if (pending) return notify('Wait for the current answer to finish.');
    if (voiceDraft) return notify('Stop recording to use a suggested prompt.');
    question.value = prompt.dataset.prompt;
    updateComposer();
    question.focus();
    return;
  }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action } = button.dataset;
  if (action === 'retry') {
    const latest = messages.at(-1);
    return ask(latest.content, { retry: true });
  }
  const card = button.closest('[data-turn]');
  const index = Number(card.dataset.turn);
  if (action === 'rethink') {
    const previous = messages.slice(0, index).findLast(turn => turn.role === 'user');
    return ask(previous?.content || '', { brief: previous?.attachment });
  }
  if (action === 'copy') {
    try {
      await navigator.clipboard.writeText(cleanAnswer(messages[index].content));
      notify('Answer copied.');
    } catch { notify('Copy is unavailable in this browser.'); }
    return;
  }
  card.querySelectorAll('[aria-pressed]').forEach(item => {
    item.setAttribute('aria-pressed', String(item === button));
  });
  notify('Thanks for your feedback.');
});

byId('attach').addEventListener('click', () => byId('file-input').click());
byId('remove-file').addEventListener('click', clearAttachment);
byId('file-input').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  if (!/\.(txt|md|csv)$/i.test(file.name) || file.size > 7000) {
    event.target.value = '';
    return notify('Choose a TXT, Markdown, or CSV file up to 7 KB.');
  }
  const next = { name: file.name, text: await file.text() };
  if (event.target.files[0] !== file) return;
  attachment = next;
  byId('attachment-name').textContent = file.name;
  byId('attachment').hidden = false;
});

const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
const mic = byId('mic');

function updateVoiceControl() {
  const active = Boolean(voiceDraft);
  const stopping = Boolean(voiceDraft?.stopping);
  const label = active ? 'Stop recording' : 'Start voice input';
  mic.classList.toggle('is-recording', active);
  mic.setAttribute('aria-label', label);
  mic.title = label;
  mic.disabled = stopping;
  mic.querySelector('.voice-mic').toggleAttribute('hidden', active);
  mic.querySelector('.voice-stop').toggleAttribute('hidden', !active);
  byId('voice-status').textContent = stopping ? 'Finishing…' : active ? 'Listening…' : '';
  question.readOnly = active;
  updateComposer();
}

function cancelVoiceInput() {
  clearTimeout(voiceRestart);
  if (!voiceDraft) return;
  const recognition = voiceRecognition;
  voiceRecognition = null;
  voiceDraft = null;
  try { recognition?.abort(); } catch {}
  updateVoiceControl();
}

function listenForVoice() {
  const recognition = new Speech();
  voiceRecognition = recognition;
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onresult = event => {
    if (voiceRecognition !== recognition) return;
    const spoken = Array.from(event.results, result => result[0].transcript.trim()).filter(Boolean).join(' ');
    const separator = spoken && voiceDraft.text && !/\s$/.test(voiceDraft.text) ? ' ' : '';
    question.value = (voiceDraft.text + separator + spoken).slice(0, question.maxLength);
    question.scrollTop = question.scrollHeight;
  };
  recognition.onerror = event => {
    if (voiceRecognition !== recognition || event.error === 'no-speech') return;
    cancelVoiceInput();
    notify(event.error === 'not-allowed' || event.error === 'service-not-allowed'
      ? 'Allow microphone access to use voice input.'
      : 'Voice input was interrupted. Tap the microphone to try again.');
  };
  recognition.onend = () => {
    if (voiceRecognition !== recognition) return;
    voiceRecognition = null;
    if (voiceDraft.stopping) {
      cancelVoiceInput();
      return;
    }
    // Some browsers end even continuous recognition after a pause.
    voiceDraft.text = question.value;
    voiceRestart = setTimeout(listenForVoice, 350);
  };
  try {
    recognition.start();
  } catch {
    voiceRecognition = null;
    cancelVoiceInput();
    notify('Voice input could not start. Tap the microphone to try again.');
  }
}

if (Speech) {
  mic.hidden = false;
  mic.addEventListener('click', () => {
    if (!voiceDraft) {
      voiceDraft = { text: question.value, stopping: false };
      updateVoiceControl();
      listenForVoice();
      return;
    }
    if (!voiceRecognition) return cancelVoiceInput();
    voiceDraft.stopping = true;
    updateVoiceControl();
    try {
      voiceRecognition.stop();
    } catch {
      cancelVoiceInput();
    }
  });
  window.addEventListener('pagehide', cancelVoiceInput);
}

const sharedPrompt = new URLSearchParams(location.search).get('ask');
if (sharedPrompt) {
  activeId = null;
  messages = [];
  question.value = sharedPrompt.slice(0, question.maxLength);
}
renderThread();
updateComposer();

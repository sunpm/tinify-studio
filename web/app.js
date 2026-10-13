const $ = (selector) => document.querySelector(selector);
const native = Boolean(window.__TAURI__);
const invoke = (command, args = {}) => {
  if (!native) return Promise.reject('请在桌面应用中使用此功能。');
  return window.__TAURI__.core.invoke(command, args);
};
const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sizeText = (bytes) => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const methods = {fit:'完整放入', cover:'智能裁剪', thumb:'主体缩略图', width:'按宽缩放', height:'按高缩放'};
let files = [], results = [], failures = [];
let hasKey = false, busy = false, stopped = false, importing = false;
let toastTimer;
let rows = [{label:'常用尺寸', width:800, height:800, mode:'fit'}];
try {
  const saved = JSON.parse(localStorage.getItem('tinify-sizes'));
  if (Array.isArray(saved) && saved.length > 0 && saved.length <= 10 && saved.every(r => methods[r.mode] && Number.isInteger(r.width) && r.width > 0 && r.width <= 10000 && Number.isInteger(r.height) && r.height > 0 && r.height <= 10000)) {
    rows = saved.map(r => ({label:String(r.label).slice(0,40), width:r.width, height:r.height, mode:r.mode}));
  }
} catch { /* A damaged preset must not prevent the workspace from opening. */ }

function toast(message, error = false) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').classList.toggle('error', error);
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, error ? 9000 : 4500);
}
function saveRows() {
  try { localStorage.setItem('tinify-sizes', JSON.stringify(rows)); } catch { /* Presets are optional. */ }
}
function renderSizes() {
  $('#size-list').innerHTML = rows.map((r, i) => `<div class="size-card" data-index="${i}">
    <div class="size-card-top"><span class="size-name"><span>${String(i+1).padStart(2,'0')}</span>${escapeHtml(r.label)}</span><button class="icon-button remove-size" aria-label="删除尺寸 ${i+1}" ${rows.length === 1 ? 'disabled' : ''}>${icon('close')}</button></div>
    <div class="size-fields"><label>宽度<input class="dimension-input" data-field="width" type="number" min="1" max="10000" step="1" value="${r.width}" aria-label="尺寸 ${i+1} 宽度" ${r.mode === 'height' ? 'disabled' : ''}></label><span class="multiply">×</span><label>高度<input class="dimension-input" data-field="height" type="number" min="1" max="10000" step="1" value="${r.height}" aria-label="尺寸 ${i+1} 高度" ${r.mode === 'width' ? 'disabled' : ''}></label><label>缩放方式<select data-field="mode" aria-label="尺寸 ${i+1} 缩放方式">${Object.entries(methods).map(([value,label]) => `<option value="${value}" ${value === r.mode ? 'selected' : ''}>${label}</option>`).join('')}</select></label></div></div>`).join('');
  $('#size-count').textContent = `${rows.length} / 10`;
  $('#add-size').disabled = busy || rows.length >= 10;
  updateSummary();
}
function getSpecs() {
  return rows.map((r, i) => {
    const width = r.mode === 'height' ? null : Number(r.width);
    const height = r.mode === 'width' ? null : Number(r.height);
    for (const value of [width, height]) {
      if (value !== null && (!Number.isInteger(value) || value < 1 || value > 10000)) throw new Error(`第 ${i+1} 组尺寸须为 1–10000 的整数。`);
    }
    return {label:r.label, method:['width','height'].includes(r.mode) ? 'scale' : r.mode, width, height};
  });
}
function getJobs() {
  const unique = new Map();
  for (const file of files) for (const spec of getSpecs()) {
    const key = JSON.stringify([file.id, spec.method, spec.width, spec.height]);
    unique.set(key, {key, file, spec});
  }
  return [...unique.values()];
}
function updateSummary() {
  let jobs;
  try { jobs = getJobs(); } catch (e) {
    $('#job-summary').textContent = e.message;
    $('#process-button').disabled = true;
    return;
  }
  const remaining = jobs.filter(j => !results.some(r => r.key === j.key));
  $('#job-summary').textContent = `${files.length} 张图片 · ${jobs.length} 个输出版本`;
  $('#process-button').disabled = busy || importing || (files.length > 0 && !remaining.length);
  $('#process-button span').textContent = busy ? '正在处理…' : results.length && remaining.length ? '继续处理' : '开始处理';
  $('#clear-images').disabled = busy || importing || !files.length;
  $('#add-size').disabled = busy || rows.length >= 10;
  $('#key-button').disabled = busy;
  $('#download-all').disabled = busy || !results.length;
  $('#clear-results').disabled = busy || (!results.length && !failures.length);
  $('#drop-zone').disabled = busy || importing;
  document.body.classList.toggle('busy', busy);
  document.querySelectorAll('.presets button, .remove-image, .result-download, #size-list input, #size-list select, .remove-size').forEach(el => { el.disabled = busy; });
  rows.forEach((r,i) => {
    const card = $(`.size-card[data-index="${i}"]`);
    if (card) {
      card.querySelector('[data-field="width"]').disabled = busy || r.mode === 'height';
      card.querySelector('[data-field="height"]').disabled = busy || r.mode === 'width';
      card.querySelector('.remove-size').disabled = busy || rows.length === 1;
    }
  });
}
function renderImages() {
  $('#image-count').textContent = files.length;
  $('#queue-size').textContent = files.length ? `${sizeText(files.reduce((sum,f) => sum + f.size,0))} / 100 MB` : '';
  $('#image-list').innerHTML = files.length ? files.map(f => `<div class="image-row"><img class="image-thumb" src="${f.preview}" alt="${escapeHtml(f.name)}"><div class="image-meta"><strong title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</strong><small>${f.width ? `${f.width} × ${f.height} · ` : ''}${sizeText(f.size)}</small></div><span class="status-label ${f.status === '失败' ? 'error' : ''}">${escapeHtml(f.status || '待处理')}</span><button class="icon-button remove-image" data-id="${f.id}" aria-label="移除 ${escapeHtml(f.name)}">${icon('close')}</button></div>`).join('') : '<div class="empty-queue">'+icon('image')+'<span>暂无图片</span></div>';
  updateSummary();
}
function dimensions(preview) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve({width:img.naturalWidth,height:img.naturalHeight});
    img.onerror = () => resolve({width:0,height:0});
    img.src = preview;
  });
}
async function addFiles(paths) {
  if (busy || importing) return;
  if (!native) { $('#preview-files').click(); return; }
  importing = true; updateSummary();
  try {
    const report = await invoke('import_images', {paths:paths || null});
    for (const file of report.files) files.push({...file, ...await dimensions(file.preview)});
    if (report.errors.length) toast(report.errors.join('\n'), true);
    renderImages();
  } catch (e) { toast(String(e), true); }
  finally { importing = false; updateSummary(); }
}
function renderResults() {
  $('#result-count').textContent = results.length;
  $('#results-description').hidden = !results.length && !failures.length;
  $('#results-description').textContent = `${sizeText(results.reduce((sum,r) => sum + r.size,0))}${failures.length ? ` · ${failures.length} 项失败` : ''}`;
  $('#results-body').innerHTML = results.length || failures.length ? results.map(r => `<div class="result-row"><div class="result-name" title="${escapeHtml(r.name)}">${escapeHtml(r.name)}<small>${escapeHtml(r.fileName)} · ${escapeHtml(r.spec.label)}</small></div><span class="result-dimensions">${r.width} × ${r.height}</span><span class="result-size">${sizeText(r.size)}</span><button class="button result-download" data-id="${r.id}">${icon('download')}保存</button></div>`).join('') + failures.map(f => `<div class="result-row"><div class="result-name">${escapeHtml(f.file.name)}<small>${escapeHtml(f.spec.label)} · ${escapeHtml(f.message)}</small></div><span class="status-label error">处理失败</span></div>`).join('') : '<div class="results-empty"><span class="result-icon">'+icon('download')+'</span><strong>暂无结果</strong></div>';
  updateSummary();
}
async function start() {
  if (busy || importing) return;
  if (!files.length) { toast('请先添加图片。'); return; }
  if (!native) { toast('这是界面预览。请打开桌面应用连接 TinyPNG。'); return; }
  if (!hasKey) { $('#key-dialog').showModal(); return; }
  let jobs;
  try { jobs = getJobs().filter(j => !results.some(r => r.key === j.key)); }
  catch (e) { toast(e.message,true); return; }
  if (!jobs.length) return;
  busy = true; stopped = false; failures = [];
  $('#stop-button').hidden = false; $('#stop-button').disabled = false;
  $('#stop-button').textContent = '完成当前项后停止';
  $('#progress-wrap').hidden = false; $('#progress').max = jobs.length; $('#progress').value = 0;
  updateSummary();
  let done = 0;
  try {
    // Sequential requests keep API usage and memory predictable; successful jobs are reused on retry.
    for (const job of jobs) {
      if (stopped) break;
      job.file.status = '处理中'; renderImages();
      $('#progress-text').textContent = `${done + 1} / ${jobs.length} · ${job.file.name} · ${job.spec.label}`;
      try {
        const result = await invoke('process_image', {id:job.file.id,spec:job.spec});
        results.push({...result,key:job.key,fileName:job.file.name,spec:job.spec});
        job.file.status = failures.some(f => f.file.id === job.file.id) ? '部分失败' : '已处理';
        if (result.count !== null) {
          $('#compression-count').hidden = false;
          $('#compression-count').textContent = `本月已用 ${result.count} 次压缩`;
        }
      } catch (e) {
        const message = String(e);
        failures.push({...job,message}); job.file.status = '失败';
        if (/HTTP (401|402|429)/.test(message)) { stopped = true; toast(message,true); }
      }
      done += 1; $('#progress').value = done; renderImages(); renderResults();
    }
  } finally {
    busy = false; $('#stop-button').hidden = true;
    $('#progress-text').textContent = `${stopped ? '队列已停止' : '处理完成'} · ${done - failures.length} 项成功${failures.length ? ` · ${failures.length} 项失败` : ''}`;
    renderResults(); renderImages();
    if (!stopped) toast(failures.length ? '部分处理失败，可重试。' : '处理完成。', Boolean(failures.length));
  }
}
async function exportResults(ids, zip) {
  try {
    const path = await invoke('export_results',{ids,zip});
    if (path) toast(`已保存到\n${path}`);
  } catch (e) { toast(String(e), true); }
}
function renderKey() {
  $('#key-label').textContent = hasKey ? 'API Key 已设置' : '设置 API Key';
  $('#key-indicator').classList.toggle('ready', hasKey);
  $('#forget-key').hidden = !hasKey;
}
$('#key-button').addEventListener('click', () => {
  if (!native) { toast('密钥在桌面应用中设置，界面预览不接收密钥。'); return; }
  $('#key-error').textContent = ''; $('#api-key').value = ''; $('#key-dialog').showModal();
});
$('#close-key').addEventListener('click', () => $('#key-dialog').close());
$('#key-dialog').addEventListener('close', () => { $('#api-key').value = ''; });
$('#key-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = $('#key-form button[type="submit"]'); submit.disabled = true;
  try {
    await invoke('save_key',{key:$('#api-key').value.trim(),remember:$('#remember-key').checked});
    hasKey = true; renderKey(); $('#key-dialog').close(); toast('API Key 已设置。');
  } catch (e) { $('#key-error').textContent = String(e); }
  finally { submit.disabled = false; }
});
$('#forget-key').addEventListener('click', async () => {
  try { await invoke('forget_key'); hasKey = false; renderKey(); $('#key-dialog').close(); toast('密钥已移除。'); }
  catch (e) { $('#key-error').textContent = String(e); }
});
$('#drop-zone').addEventListener('click', () => addFiles());
$('#clear-images').addEventListener('click', async () => {
  try { for (const file of files) { if (native) await invoke('remove_image',{id:file.id}); } files = []; renderImages(); }
  catch (e) { toast(String(e),true); }
});
$('#image-list').addEventListener('click', async (event) => {
  const button = event.target.closest('.remove-image');
  if (!button || busy) return;
  try { if (native) await invoke('remove_image',{id:button.dataset.id}); files = files.filter(f => f.id !== button.dataset.id); renderImages(); }
  catch (e) { toast(String(e),true); }
});
$('#size-list').addEventListener('input', event => {
  const {field} = event.target.dataset;
  if (!field || busy) return;
  const index = Number(event.target.closest('.size-card').dataset.index);
  rows[index][field] = field === 'mode' ? event.target.value : event.target.valueAsNumber;
  if (field === 'mode') {
    const card = event.target.closest('.size-card');
    card.querySelector('[data-field="width"]').disabled = event.target.value === 'height';
    card.querySelector('[data-field="height"]').disabled = event.target.value === 'width';
  }
  saveRows(); updateSummary();
});
$('#size-list').addEventListener('click', event => {
  const button = event.target.closest('.remove-size');
  if (!button || busy || rows.length === 1) return;
  rows.splice(Number(button.closest('.size-card').dataset.index),1); saveRows(); renderSizes();
});
$('#add-size').addEventListener('click', () => {
  if (busy || rows.length >= 10) return;
  const previous = rows.findLast(row => row.label === '自定义尺寸') ?? rows.at(-1);
  rows.push({...previous, label:'自定义尺寸'}); saveRows(); renderSizes();
  $('#size-list').lastElementChild.scrollIntoView({block:'nearest',behavior:'smooth'});
});
$('.presets').addEventListener('click', event => {
  const button = event.target.closest('[data-preset]'); if (!button || busy) return;
  const preset = {square:{label:'方形图片',width:800,height:800,mode:'cover'},landscape:{label:'横版图片',width:1200,height:800,mode:'fit'},thumb:{label:'商品缩略图',width:300,height:300,mode:'thumb'}}[button.dataset.preset];
  if (rows.some(r => r.width === preset.width && r.height === preset.height && r.mode === preset.mode)) { toast('这个尺寸已经在列表中了。'); return; }
  if (rows.length >= 10) { toast('最多配置 10 组尺寸。'); return; }
  rows.push(preset); saveRows(); renderSizes();
  $('#size-list').lastElementChild.scrollIntoView({block:'nearest',behavior:'smooth'});
});
$('#process-button').addEventListener('click', start);
$('#stop-button').addEventListener('click', () => { stopped = true; $('#stop-button').disabled = true; $('#stop-button').textContent = '等待当前项完成…'; });
$('#download-all').addEventListener('click', () => exportResults(results.map(r => r.id),true));
$('#results-body').addEventListener('click', event => { const button = event.target.closest('.result-download'); if (button && !busy) exportResults([button.dataset.id],false); });
$('#clear-results').addEventListener('click', async () => {
  if (busy) return;
  try { if (native) await invoke('clear_results'); results = []; failures = []; files.forEach(f => f.status = '待处理'); $('#progress-wrap').hidden = true; renderResults(); renderImages(); }
  catch (e) { toast(String(e),true); }
});

// Browser mode only previews local files and configuration; it never simulates successful processing.
$('#preview-files').addEventListener('change', async (event) => {
  for (const file of event.target.files) {
    if (files.length >= 20 || file.size > 20*1024*1024 || files.reduce((sum,f) => sum+f.size,0)+file.size > 100*1024*1024 || !['image/png','image/jpeg','image/webp','image/avif'].includes(file.type)) { toast('格式或大小超出限制。',true); continue; }
    const preview = await new Promise((resolve,reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
    files.push({id:crypto.randomUUID(),name:file.name,size:file.size,preview,...await dimensions(preview)});
  }
  event.target.value = ''; renderImages();
});
if (native) {
  window.__TAURI__.webview.getCurrentWebview().onDragDropEvent(({payload}) => {
    $('#drop-zone').classList.toggle('dragging', ['enter','over'].includes(payload.type));
    if (payload.type === 'drop') addFiles(payload.paths);
  }).catch(e => toast(`拖放不可用，请点击选择图片：${String(e)}`,true));
  invoke('key_status').then(status => { hasKey = status; renderKey(); }).catch(e => toast(String(e),true));
} else { $('#preview-notice').hidden = false; }
renderSizes(); renderImages(); renderKey(); renderResults();

import { textLink } from '../components/admin/ui';

const dirtyForms = new Set<HTMLFormElement>();
let uploading = false;
document.querySelector<HTMLElement>('[data-page-feedback]')?.focus();

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-toggle-password]')) {
  const field = document.getElementById(button.dataset.togglePassword ?? '');
  if (!(field instanceof HTMLInputElement)) continue;
  button.addEventListener('click', () => {
    const show = field.type === 'password';
    field.type = show ? 'text' : 'password';
    button.textContent = show ? 'Ocultar contraseña' : 'Mostrar contraseña';
  });
}

function status(container: ParentNode, message: string, error = false) {
  const target = container.querySelector<HTMLElement>('[data-form-status]');
  if (!target) return;
  target.setAttribute('role', error ? 'alert' : 'status');
  target.textContent = message;
  if (error) target.focus();
}
async function api(path: string, method: string, body?: BodyInit, json = false): Promise<Record<string, unknown>> {
  const response = await fetch(path, { method, credentials: 'same-origin', headers: json ? { 'Content-Type': 'application/json' } : undefined, body })
    .catch(() => { throw new Error('Revisa tu conexión e inténtalo de nuevo.'); });
  if (response.status === 401 && path !== '/api/auth/login') {
    dirtyForms.clear();
    window.location.assign('/admin/login');
    throw new Error('Tu sesión terminó. Vuelve a iniciar sesión.');
  }
  const result: Record<string, unknown> = await response.json()
    .catch(() => { throw new Error('No se pudo completar la operación. Inténtalo de nuevo.'); });
  if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'No se pudo guardar. Inténtalo de nuevo.');
  return result;
}
const productNameForm = document.querySelector<HTMLFormElement>('form[data-check-product-name]');
const productNameInput = productNameForm?.querySelector<HTMLInputElement>('input[name=nombre]') ?? null;
const productNameError = productNameForm?.querySelector<HTMLElement>('[data-product-name-error]') ?? null;
let productNameDuplicate = false;
let productNameController: AbortController | null = null;
let productNameTimer: number | undefined;
let lastCheckedName = '';

function setProductNameDuplicate(duplicate: boolean) {
  productNameDuplicate = duplicate;
  if (!productNameInput || !productNameError) return;
  productNameError.textContent = duplicate
    ? 'Ya existe un producto con ese nombre. Usa un nombre distinto.'
    : '';
  productNameInput.setAttribute('aria-invalid', duplicate ? 'true' : 'false');
  productNameInput.classList.toggle('border-red-800', duplicate);
}

async function checkProductName(force = false): Promise<boolean> {
  if (!productNameForm || !productNameInput) return false;
  const value = productNameInput.value.trim();
  if (!value) {
    lastCheckedName = '';
    setProductNameDuplicate(false);
    return false;
  }
  if (!force && value === lastCheckedName) return productNameDuplicate;
  productNameController?.abort();
  productNameController = new AbortController();
  const params = new URLSearchParams({ verificar_nombre: value });
  const excludeId = productNameForm.dataset.checkProductName;
  if (excludeId) params.set('excluir', excludeId);
  try {
    const response = await fetch(`/api/admin/productos?${params}`, {
      credentials: 'same-origin',
      signal: productNameController.signal,
    });
    if (!response.ok) return false;
    const result: unknown = await response.json();
    const exists = typeof result === 'object' && result !== null && 'existe' in result && result.existe === true;
    lastCheckedName = value;
    setProductNameDuplicate(exists);
    return exists;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return productNameDuplicate;
    return false;
  }
}

if (productNameInput) {
  productNameInput.addEventListener('input', () => {
    window.clearTimeout(productNameTimer);
    if (!productNameInput.value.trim()) {
      lastCheckedName = '';
      setProductNameDuplicate(false);
      return;
    }
    productNameTimer = window.setTimeout(() => { void checkProductName(); }, 300);
  });
  productNameInput.addEventListener('blur', () => {
    window.clearTimeout(productNameTimer);
    void checkProductName();
  });
}

for (const form of document.querySelectorAll<HTMLFormElement>('form[data-api]')) {
  form.addEventListener('invalid', event => {
    if (!(event.target instanceof HTMLElement)) return;
    for (let details = event.target.closest('details'); details; details = details.parentElement?.closest('details') ?? null) {
      details.open = true;
    }
  }, true);
  if (form.hasAttribute('data-unsaved')) form.addEventListener('input', () => dirtyForms.add(form));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (uploading) { status(form, 'Espera a que terminen de subir las fotos.', true); return; }
    if (form === productNameForm && await checkProductName(true)) {
      status(form, 'Ya existe un producto con ese nombre. Usa un nombre distinto.', true);
      productNameInput?.focus();
      return;
    }
    const data: Record<string, string> = {};
    for (const [key, value] of new FormData(form)) if (typeof value === 'string') data[key] = value;
    if (data.confirmar !== undefined && data.confirmar !== data.password) { status(form, 'Las contraseñas nuevas no coinciden.', true); return; }
    const button = form.querySelector<HTMLButtonElement>('button[type=submit]');
    const original = button?.textContent ?? '';
    const pending = form.dataset.pending ?? 'Guardando…';
    if (button) { button.disabled = true; button.textContent = pending; }
    status(form, pending);
    try {
      const result = await api(form.dataset.api!, form.dataset.method ?? 'POST', JSON.stringify(data), true);
      dirtyForms.delete(form);
      if (form.dataset.redirect) {
        const url = new URL(form.dataset.redirect, window.location.origin);
        if (form.dataset.redirectIdParam && typeof result.id === 'string') url.searchParams.set(form.dataset.redirectIdParam, result.id);
        window.location.assign(url);
      }
      else if (form.hasAttribute('data-reload')) window.location.reload();
      else { status(form, form.dataset.success ?? 'Cambios guardados.'); if (form.hasAttribute('data-reset')) form.reset(); }
    } catch (error) { status(form, error instanceof Error ? error.message : 'No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.', true); }
    finally { if (button) { button.disabled = false; button.textContent = original; } }
  });
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-delete]')) {
  button.addEventListener('click', async () => {
    if (!window.confirm(button.dataset.confirm ?? '¿Eliminar este registro?')) return;
    button.disabled = true;
    try {
      await api(button.dataset.delete!, 'DELETE');
      dirtyForms.clear();
      if (button.dataset.deleteRedirect) window.location.assign(button.dataset.deleteRedirect);
      else window.location.reload();
    }
    catch (error) { status(button.closest('form') ?? document, error instanceof Error ? error.message : 'No se pudo eliminar. Revisa tu conexión.', true); button.disabled = false; }
  });
}
window.addEventListener('beforeunload', event => { if (dirtyForms.size || uploading) event.preventDefault(); });

const photoList = document.querySelector<HTMLOListElement>('#photo-list');
const imagesInput = document.querySelector<HTMLInputElement>('#imagenes');
const upload = document.querySelector<HTMLInputElement>('#photo-upload');
const uploadStatus = document.querySelector<HTMLElement>('#upload-status');

function photoStatus(message: string, error = false) {
  if (!uploadStatus) return;
  uploadStatus.setAttribute('role', error ? 'alert' : 'status');
  uploadStatus.classList.toggle('text-red-900', error);
  uploadStatus.textContent = message;
}

function syncPhotos() {
  if (!imagesInput || !photoList) return;
  const items = [...photoList.querySelectorAll<HTMLElement>('[data-image-id]')];
  imagesInput.value = items.map(li => li.dataset.imageId).join(',');
  items.forEach((item, index) => {
    const cover = item.querySelector<HTMLElement>('[data-photo-cover]');
    const choose = item.querySelector<HTMLButtonElement>('[data-cover]');
    if (cover) cover.hidden = index !== 0;
    if (choose) choose.hidden = index === 0;
  });
  if (imagesInput.form) dirtyForms.add(imagesInput.form);
}
photoList?.addEventListener('click', event => {
  const target = event.target instanceof Element ? event.target.closest('button') : null;
  const item = target?.closest('li');
  if (!target || !item) return;
  if (target.hasAttribute('data-remove-photo')) {
    const next = item.nextElementSibling ?? item.previousElementSibling;
    item.remove();
    if (next instanceof HTMLElement) next.focus();
    else upload?.focus();
    photoStatus('Foto quitada. Guarda el producto para aplicar el cambio.');
  }
  if (target.hasAttribute('data-cover')) {
    photoList.prepend(item);
    item.focus();
    photoStatus('Portada cambiada. Guarda el producto para aplicar el cambio.');
  }
  syncPhotos();
});
async function optimizePhoto(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file)
    .catch(() => { throw new Error('No se pudo abrir la foto. Prueba con otra imagen.'); });
  try {
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No se pudo preparar la foto. Inténtalo con otra imagen.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.85));
    if (!blob) throw new Error('No se pudo preparar la foto.');
    return new File([blob], file.name.replace(/\.[^.]*$/, '') + '.webp', { type: blob.type });
  } finally { bitmap.close(); }
}
upload?.addEventListener('change', async () => {
  if (!upload.files?.length || !photoList) return;
  const files = [...upload.files];
  if (files.length + photoList.children.length > 12) {
    photoStatus('Puedes añadir hasta 12 fotos. Quita alguna antes de continuar.', true);
    upload.value = '';
    return;
  }
  uploading = true;
  upload.disabled = true;
  try {
    for (const [index, file] of files.entries()) {
      if (file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Usa fotos JPG, PNG o WebP de hasta 5 MB.');
      photoStatus(`Subiendo foto ${index + 1} de ${files.length}…`);
      const body = new FormData();
      body.set('foto', await optimizePhoto(file));
      const alt = document.querySelector<HTMLInputElement>('[name=foto_alt]')?.value.trim() || '';
      body.set('alt', alt);
      const image = await api('/api/admin/imagenes', 'POST', body);
      if (typeof image.id !== 'string') throw new Error('No se pudo subir la foto.');
      const li = document.createElement('li');
      li.dataset.imageId = image.id;
      li.tabIndex = -1;
      li.className = 'min-w-0 rounded-lg border border-marron/20 bg-crudo/50 p-3';
      const img = document.createElement('img');
      img.src = `/api/admin/imagenes/${image.id}`;
      img.alt = alt || file.name.replace(/\.[^.]*$/, '') + '.webp';
      img.width = 240; img.height = 240;
      img.className = 'aspect-square w-full rounded-md object-cover';
      const caption = document.createElement('p');
      caption.textContent = img.alt;
      caption.className = 'mt-2 text-base text-gris';
      const cover = document.createElement('span');
      cover.dataset.photoCover = '';
      cover.className = 'mt-1 inline-block rounded-full border border-emerald-600/40 bg-emerald-100 px-2.5 py-0.5 text-sm font-semibold text-emerald-900';
      cover.textContent = 'Portada';
      const controls = document.createElement('div');
      controls.className = 'mt-1 flex flex-wrap gap-x-4';
      for (const [attribute, label, accessibleLabel, className] of [
        ['data-cover', 'Usar como portada', 'Usar como portada la foto', textLink],
        ['data-remove-photo', 'Quitar foto', 'Quitar foto', 'inline-flex min-h-12 items-center py-2 text-base font-semibold text-red-800 transition hover:text-red-900'],
      ]) {
        const button = document.createElement('button'); button.type = 'button'; button.setAttribute(attribute, ''); button.textContent = label;
        button.className = className;
        button.setAttribute('aria-label', `${accessibleLabel} ${img.alt}`);
        controls.append(button);
      }
      li.append(img, caption, cover, controls); photoList.append(li); syncPhotos();
    }
    photoStatus('Fotos añadidas. Guarda el producto para conservarlas.');
  } catch (error) { photoStatus(error instanceof Error ? error.message : 'No se pudo subir la foto. Revisa tu conexión.', true); }
  finally { uploading = false; upload.disabled = false; upload.value = ''; }
});

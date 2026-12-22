import { badgeSuccess, badgeWarning } from '../components/admin/ui';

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

// Verificación en vivo contra D1 para nombres duplicados (productos y categorías)
interface NameChecker {
  check: (force?: boolean) => Promise<boolean>;
  input: HTMLInputElement;
  errorMessage: string;
}
const nameCheckers = new WeakMap<HTMLFormElement, NameChecker>();

for (const form of document.querySelectorAll<HTMLFormElement>('form[data-check-name-endpoint]')) {
  const endpoint = form.dataset.checkNameEndpoint!;
  const fieldName = form.dataset.checkNameField || 'nombre';
  const excludeId = form.dataset.checkNameExclude || '';
  const errorMessage = form.dataset.checkNameError || 'Ese nombre ya existe. Usa un nombre distinto.';
  const nameInput = form.querySelector<HTMLInputElement>(`input[name=${fieldName}]`);
  const nameError = form.querySelector<HTMLElement>('[data-name-error]');
  if (!nameInput || !nameError) continue;

  let isDuplicate = false;
  let controller: AbortController | null = null;
  let timer: number | undefined;
  let lastChecked = '';

  const setDuplicate = (duplicate: boolean) => {
    isDuplicate = duplicate;
    nameError.textContent = duplicate ? errorMessage : '';
    nameInput.setAttribute('aria-invalid', duplicate ? 'true' : 'false');
    nameInput.classList.toggle('border-red-800', duplicate);
  };

  const check = async (force = false): Promise<boolean> => {
    const value = nameInput.value.trim();
    if (!value) {
      lastChecked = '';
      setDuplicate(false);
      return false;
    }
    if (!force && value === lastChecked) return isDuplicate;
    controller?.abort();
    controller = new AbortController();
    const params = new URLSearchParams({ verificar_nombre: value });
    if (excludeId) params.set('excluir', excludeId);
    try {
      const response = await fetch(`${endpoint}?${params}`, {
        credentials: 'same-origin',
        signal: controller.signal,
      });
      if (!response.ok) return false;
      const result: unknown = await response.json();
      const exists = typeof result === 'object' && result !== null && 'existe' in result && result.existe === true;
      lastChecked = value;
      setDuplicate(exists);
      return exists;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return isDuplicate;
      return false;
    }
  };

  nameInput.addEventListener('input', () => {
    window.clearTimeout(timer);
    if (!nameInput.value.trim()) {
      lastChecked = '';
      setDuplicate(false);
      return;
    }
    timer = window.setTimeout(() => { void check(); }, 300);
  });
  nameInput.addEventListener('blur', () => {
    window.clearTimeout(timer);
    void check();
  });

  nameCheckers.set(form, { check, input: nameInput, errorMessage });
}

// Vista previa de precio en pesos chilenos
const priceInput = document.querySelector<HTMLInputElement>('[data-price-input]');
const pricePreview = document.querySelector<HTMLElement>('[data-price-preview]');
if (priceInput && pricePreview) {
  const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' });
  const updatePrice = () => {
    const raw = priceInput.value.trim();
    if (!raw) {
      pricePreview.textContent = 'Ejemplo: 25000 se verá como $25.000 CLP';
      return;
    }
    const number = Number(raw);
    pricePreview.textContent = Number.isSafeInteger(number) && number >= 0
      ? `Se verá como ${clp.format(number)} CLP`
      : 'Escribe un precio entero sin puntos ni comas.';
  };
  priceInput.addEventListener('input', updatePrice);
}

// Insignia en vivo de Borrador / En el catálogo
const publishToggle = document.querySelector<HTMLInputElement>('[data-publish-toggle]');
const publishBadge = document.querySelector<HTMLElement>('[data-publish-badge]');
if (publishToggle && publishBadge) {
  const syncPublishBadge = () => {
    const published = publishToggle.checked;
    publishBadge.textContent = published ? 'En el catálogo' : 'Borrador';
    publishBadge.className = `shrink-0 ${published ? badgeSuccess : badgeWarning}`;
  };
  publishToggle.addEventListener('change', syncPublishBadge);
}

// Edición en línea y reordenamiento de categorías
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-toggle-edit-category]')) {
  const id = button.dataset.toggleEditCategory;
  if (!id) continue;
  button.addEventListener('click', () => {
    const view = document.querySelector<HTMLElement>(`[data-category-view="${id}"]`);
    const edit = document.querySelector<HTMLElement>(`[data-category-edit="${id}"]`);
    if (!view || !edit) return;
    view.hidden = true;
    edit.hidden = false;
    edit.querySelector<HTMLInputElement>('input[name=titulo]')?.focus();
  });
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-cancel-edit-category]')) {
  const id = button.dataset.cancelEditCategory;
  if (!id) continue;
  button.addEventListener('click', () => {
    const view = document.querySelector<HTMLElement>(`[data-category-view="${id}"]`);
    const edit = document.querySelector<HTMLElement>(`[data-category-edit="${id}"]`);
    if (!view || !edit) return;
    edit.hidden = true;
    view.hidden = false;
    view.querySelector<HTMLButtonElement>(`[data-toggle-edit-category="${id}"]`)?.focus();
  });
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-move-category]')) {
  button.addEventListener('click', async () => {
    const id = button.dataset.moveCategory;
    const direction = button.dataset.moveDirection;
    if (!id || !direction) return;
    button.disabled = true;
    const listStatus = document.querySelector<HTMLElement>('[data-category-list-status]');
    if (listStatus) listStatus.textContent = '';
    try {
      await api(`/api/admin/categorias/${id}`, 'PATCH', JSON.stringify({ mover: direction }), true);
      window.location.reload();
    } catch (error) {
      if (listStatus) {
        listStatus.textContent = error instanceof Error ? error.message : 'No se pudo cambiar el orden.';
        listStatus.focus();
      }
      button.disabled = false;
    }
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
    const checker = nameCheckers.get(form);
    if (checker && await checker.check(true)) {
      status(form, checker.errorMessage, true);
      checker.input.focus();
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
    catch (error) {
      const listStatus = document.querySelector<HTMLElement>('[data-category-list-status]');
      const message = error instanceof Error ? error.message : 'No se pudo eliminar. Revisa tu conexión.';
      if (listStatus && !button.closest('form')) {
        listStatus.textContent = message;
        listStatus.focus();
      } else {
        status(button.closest('form') ?? document, message, true);
      }
      button.disabled = false;
    }
  });
}
window.addEventListener('beforeunload', event => { if (dirtyForms.size || uploading) event.preventDefault(); });

const photoList = document.querySelector<HTMLOListElement>('#photo-list');
const imagesInput = document.querySelector<HTMLInputElement>('#imagenes');
const upload = document.querySelector<HTMLInputElement>('#photo-upload');
const uploadStatus = document.querySelector<HTMLElement>('#upload-status');
const photoCount = document.querySelector<HTMLElement>('#photo-count');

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
  if (photoCount) photoCount.textContent = `${items.length} de 12 fotos`;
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
    const productName = document.querySelector<HTMLInputElement>('input[name=nombre]')?.value.trim() || '';
    for (const [index, file] of files.entries()) {
      if (file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Usa fotos JPG, PNG o WebP de hasta 5 MB.');
      photoStatus(`Subiendo foto ${index + 1} de ${files.length}…`);
      const body = new FormData();
      body.set('foto', await optimizePhoto(file));
      body.set('alt', productName);
      const image = await api('/api/admin/imagenes', 'POST', body);
      if (typeof image.id !== 'string') throw new Error('No se pudo subir la foto.');
      const number = photoList.children.length + 1;
      const li = document.createElement('li');
      li.dataset.imageId = image.id;
      li.tabIndex = -1;
      li.className = 'min-w-0 rounded-lg border border-marron/20 bg-crudo/50 p-2.5';
      const img = document.createElement('img');
      img.src = `/api/admin/imagenes/${image.id}`;
      img.alt = productName || `Foto ${number}`;
      img.width = 240; img.height = 240;
      img.className = 'aspect-square w-full rounded-md object-cover';
      const controls = document.createElement('div');
      controls.className = 'mt-2 flex flex-col gap-1';
      const cover = document.createElement('span');
      cover.dataset.photoCover = '';
      cover.className = 'inline-flex w-fit items-center rounded-full border border-emerald-600/40 bg-emerald-100 px-2.5 py-0.5 text-sm font-semibold text-emerald-900';
      cover.textContent = 'Portada';
      controls.append(cover);
      for (const [attribute, labelText, accessibleLabel, className] of [
        ['data-cover', 'Usar como portada', `Usar como portada la foto ${number}`, 'inline-flex min-h-10 items-center text-left text-sm font-semibold text-marron transition hover:text-turquesa'],
        ['data-remove-photo', 'Quitar', `Quitar foto ${number}`, 'inline-flex min-h-10 items-center text-left text-sm font-semibold text-red-800 transition hover:text-red-900'],
      ]) {
        const button = document.createElement('button'); button.type = 'button'; button.setAttribute(attribute, ''); button.textContent = labelText;
        button.className = className;
        button.setAttribute('aria-label', accessibleLabel);
        controls.append(button);
      }
      li.append(img, controls); photoList.append(li); syncPhotos();
    }
    photoStatus('Fotos añadidas. Guarda el producto para conservarlas.');
  } catch (error) { photoStatus(error instanceof Error ? error.message : 'No se pudo subir la foto. Revisa tu conexión.', true); }
  finally { uploading = false; upload.disabled = false; upload.value = ''; }
});

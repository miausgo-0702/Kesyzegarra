import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { InstagramReelEmbed } from '../src/components/InstagramReelEmbed.jsx';
import { ReelsGallery } from '../src/components/ReelsGallery.jsx';
import { ErrorBoundary } from '../src/components/ErrorBoundary.jsx';
import { EMBED_SRC, _resetInstagramLoader, loadInstagramScript } from '../src/hooks/instagram.js';
import { REELS, isReelId } from '../src/data/reels.js';
import { mount } from '../src/main.jsx';

// jsdom no descarga scripts externos: capturamos el <script> de Instagram y simulamos su resultado
const lastScript = () => [...document.head.querySelectorAll('script')].find((s) => s.src === EMBED_SRC);
const instagramLoads = () => {
  const process = vi.fn(() => {
    // Instagram cambia cada blockquote por un iframe
    document.querySelectorAll('blockquote.instagram-media').forEach((b) => {
      const f = document.createElement('iframe'); b.replaceWith(f);
      setTimeout(() => f.dispatchEvent(new Event('load')), 10);
    });
  });
  window.instgrm = { Embeds: { process } };
  lastScript().onload();
  return process;
};
const setOnline = (v) => Object.defineProperty(window.navigator, 'onLine', { value: v, configurable: true });

beforeEach(() => { vi.useFakeTimers(); _resetInstagramLoader(); delete window.instgrm; setOnline(true); document.head.innerHTML = ''; });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('lista de reels', () => {
  it('tiene los 5 reels pedidos, con códigos válidos', () => {
    expect(REELS.map((r) => r.id)).toEqual(['DgrjJ6nNdB2', 'Dgm6jfftN6S', 'DgmbKvCzfgq', 'DgkWbvaTmbq', 'DghyDBXNv4Y']);
    expect(REELS.every((r) => isReelId(r.id))).toBe(true);
    expect(isReelId('x"><script>')).toBe(false);
  });
});

describe('InstagramReelEmbed', () => {
  it('inserta el blockquote, carga embed.js una sola vez y llama a process()', async () => {
    render(<><InstagramReelEmbed id="DgrjJ6nNdB2" index={0} /><InstagramReelEmbed id="Dgm6jfftN6S" index={1} /></>);
    expect(document.querySelectorAll('blockquote.instagram-media')).toHaveLength(2);
    expect(document.querySelector('blockquote').dataset.instgrmPermalink).toBe('https://www.instagram.com/reel/DgrjJ6nNdB2/?utm_source=ig_embed&utm_campaign=loading');
    expect(document.head.querySelectorAll('script')).toHaveLength(1);
    expect(screen.getAllByText('Cargando reel…')).toHaveLength(2);
    let process;
    await act(async () => { process = instagramLoads(); });
    expect(process).toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(screen.queryByText('Cargando reel…')).toBeNull();
    expect(document.querySelectorAll('.ig-reel--listo')).toHaveLength(2);
  });

  it('si el script no carga muestra el respaldo con link y deja reintentar', async () => {
    render(<InstagramReelEmbed id="DgmbKvCzfgq" index={2} />);
    await act(async () => { lastScript().onerror(); });
    expect(screen.getByRole('status').textContent).toMatch(/No se pudo cargar Instagram/);
    expect(screen.getByText('Ver en Instagram').getAttribute('href')).toBe('https://www.instagram.com/reel/DgmbKvCzfgq/');
    // Reintentar vuelve a pedir el script
    await act(async () => { fireEvent.click(screen.getByText('Reintentar')); });
    expect(lastScript()).toBeTruthy();
    await act(async () => { instagramLoads(); });
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(document.querySelector('.ig-reel--listo')).toBeTruthy();
  });

  it('si Instagram no responde a tiempo pasa al respaldo', async () => {
    render(<InstagramReelEmbed id="DgkWbvaTmbq" index={3} />);
    await act(async () => { vi.advanceTimersByTime(13000); });
    expect(screen.getByRole('status').textContent).toMatch(/tardó demasiado/);
  });

  it('sin conexión no intenta cargar y lo explica', async () => {
    setOnline(false);
    render(<ReelsGallery />);
    expect(document.head.querySelectorAll('script')).toHaveLength(0);
    expect(screen.getByText(/Sin conexión/)).toBeTruthy();
    expect(screen.getAllByText('No hay conexión a internet.')).toHaveLength(5);
  });

  it('al desmontar saca el contenido de Instagram', async () => {
    const { unmount, container } = render(<InstagramReelEmbed id="DghyDBXNv4Y" index={4} />);
    await act(async () => { instagramLoads(); });
    const frame = container.querySelector('.ig-reel__frame');
    expect(frame.querySelector('iframe')).toBeTruthy();
    unmount();
    expect(frame.innerHTML).toBe('');
  });

  it('rechaza un código inválido sin insertar nada', () => {
    render(<InstagramReelEmbed id={'<img src=x onerror=alert(1)>'} />);
    expect(document.querySelector('blockquote')).toBeNull();
    expect(screen.getByText(/Código de reel inválido/)).toBeTruthy();
  });
});

describe('cargador de Instagram', () => {
  it('se puede reintentar después de un error', async () => {
    const p1 = loadInstagramScript();
    lastScript().onerror();
    await expect(p1).rejects.toThrow('no-cargo');
    const p2 = loadInstagramScript();
    window.instgrm = { Embeds: { process() {} } };
    lastScript().onload();
    await expect(p2).resolves.toBe(window.instgrm);
  });
});

describe('ErrorBoundary y mount()', () => {
  it('contiene el error de un componente', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Roto = () => { throw new Error('falló el componente'); };
    render(<ErrorBoundary><Roto /></ErrorBoundary>);
    expect(screen.getByRole('alert').textContent).toMatch(/falló el componente/);
    spy.mockRestore();
  });

  it('mount() monta y desmonta, y avisa si la vista no existe', async () => {
    setOnline(false);
    const el = document.createElement('div'); document.body.appendChild(el);
    let off;
    await act(async () => { off = mount(el, 'reels'); });
    expect(el.querySelectorAll('.ig-reel')).toHaveLength(5);
    await act(async () => { off(); });
    expect(el.innerHTML).toBe('');
    expect(() => mount(el, 'nada')).toThrow(/no existe la vista/);
  });
});

/* Reels de Instagram que se muestran en la pantalla "Videos" de VendiX
   (hoy: 5 reels de la cuenta code.xr con diseños de paneles).
   Para agregar o quitar uno, editá esta lista: solo hace falta el código del reel
   (lo que va después de /reel/ en el link de Instagram). */
export const REELS = [
  { id: 'DgrjJ6nNdB2' },
  { id: 'Dgm6jfftN6S' },
  { id: 'DgmbKvCzfgq' },
  { id: 'DgkWbvaTmbq' },
  { id: 'DghyDBXNv4Y' }
];

// Un código de reel válido: letras, números, guion y guion bajo
export const isReelId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{5,40}$/.test(id);

export const reelUrl = (id) => `https://www.instagram.com/reel/${id}/`;
// El link de inserción con los parámetros que pide Instagram
export const reelEmbedUrl = (id) => `${reelUrl(id)}?utm_source=ig_embed&utm_campaign=loading`;

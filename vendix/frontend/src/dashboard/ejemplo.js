/* Datos de ejemplo del panel (para `npm run dev` y las pruebas) */
export function modeloEjemplo() {
  const dias = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const semana = dias.map((d, i) => ({ corto: d, largo: `${d} ${i + 2}/12`, valor: [66000, 87800, 90355, 63900, 83300, 66900, 40780][i], ventas: [14, 19, 21, 13, 18, 15, 9][i] }));
  const mes = Array.from({ length: 30 }, (_, i) => ({ corto: String(i + 1), largo: `${i + 1}/11`, valor: 40000 + ((i * 7919) % 60000), ventas: 8 + (i % 12) }));
  const anio = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'].map((m, i) => ({ corto: m, largo: `${m} 2026`, valor: 900000 + i * 90000, ventas: 300 + i * 12 }));
  return {
    moneda: 'ARS',
    saludo: { texto: 'Buenas tardes', usuario: 'Admin', negocio: 'MI KIOSCO', fecha: 'martes 8 de diciembre' },
    kpis: [
      { id: 'hoy', titulo: 'Ventas de hoy', valor: 40780, formato: 'money', cambio: -12.4, vs: 'vs. ayer a esta hora', icono: 'dollar', color: 'blue', go: 'consultas' },
      { id: 'ops', titulo: 'Operaciones de hoy', valor: 9, formato: 'int', cambio: 12.5, vs: 'vs. ayer a esta hora', icono: 'bag', color: 'indigo', go: 'envivo' },
      { id: 'cli', titulo: 'Clientes', valor: 42, formato: 'int', cambio: 200, vs: 'compraron este mes vs. el pasado', icono: 'users', color: 'violet', go: 'entidades' },
      { id: 'prod', titulo: 'Productos', valor: 54, formato: 'int', cambio: null, etiqueta: '3 con stock bajo', tono: 'warn', vs: 'inventario $ 1.461.758', icono: 'box', color: 'cyan', go: 'productos' }
    ],
    series: {
      semana: { puntos: semana, total: semana.reduce((s, p) => s + p.valor, 0), anterior: 480000, vs: 'vs. 7 días anteriores' },
      mes: { puntos: mes, total: mes.reduce((s, p) => s + p.valor, 0), anterior: 1900000, vs: 'vs. 30 días anteriores' },
      anio: { puntos: anio, total: anio.reduce((s, p) => s + p.valor, 0), anterior: 0, vs: '' }
    },
    periodoMedios: 'Este mes',
    medios: [{ nombre: 'Efectivo', monto: 251691 }, { nombre: 'Mercado Pago', monto: 164062 }, { nombre: 'Tarjeta débito', monto: 103469 }, { nombre: 'Transferencia', monto: 58039 }, { nombre: 'Cuenta corriente', monto: 23585 }],
    categorias: [{ nombre: 'Bebidas', monto: 210000 }, { nombre: 'Almacén', monto: 150000 }, { nombre: 'Snacks', monto: 90000 }, { nombre: 'Limpieza', monto: 52000 }, { nombre: 'Frescos', monto: 48000 }, { nombre: 'Farmacia', monto: 12000 }, { nombre: 'Tabacos', monto: 9000 }],
    recientes: [
      { numero: 'VTA-002068', fecha: '1', hora: 'hace 5 min', cliente: 'Consumidor final', medio: 'Efectivo', total: 4180, estado: 'cobrada' },
      { numero: 'VTA-002067', fecha: '2', hora: 'hace 22 min', cliente: 'María González', medio: 'Cuenta corriente', total: 7600, estado: 'cuenta' },
      { numero: 'VTA-002066', fecha: '3', hora: 'hace 40 min', cliente: 'Consumidor final', medio: 'Efectivo', total: -900, estado: 'devolucion' },
      { numero: 'VTA-002065', fecha: '4', hora: 'hace 1 h', cliente: 'Consumidor final', medio: 'Mercado Pago', total: 2400, estado: 'anulada' }
    ],
    acciones: [
      { id: 'vender', titulo: 'Nueva venta', icono: 'cart', go: 'terminal', color: 'blue' },
      { id: 'producto', titulo: 'Cargar producto', icono: 'plus', go: 'productos', color: 'indigo' },
      { id: 'caja', titulo: 'Abrir caja', icono: 'cash', go: 'caja', color: 'green' },
      { id: 'reportes', titulo: 'Reportes', icono: 'chart', go: 'consultas', color: 'violet' },
      { id: 'compras', titulo: 'Compras', icono: 'truck', go: 'compras', color: 'amber' },
      { id: 'finanzas', titulo: 'Finanzas', icono: 'wallet', go: 'finanzas', color: 'cyan' }
    ]
  };
}

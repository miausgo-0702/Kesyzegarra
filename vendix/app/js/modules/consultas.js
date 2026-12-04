App.register('consultas', {
  title: 'Consultas y reportes',
  render(root) {
    let tab = 'ventas';
    let desde = new Date(new Date().setDate(1)).toISOString().slice(0, 10);
    let hasta = U.today();

    const inRange = d => { const x = (d || '').slice(0, 10); return (!desde || x >= desde) && (!hasta || x <= hasta); };

    const filters = () => `<div class="filters">
      <div class="field sm"><label>Desde</label><input type="date" id="cDesde" value="${desde}"></div>
      <div class="field sm"><label>Hasta</label><input type="date" id="cHasta" value="${hasta}"></div>
      <button class="btn" id="cMes">Este mes</button><button class="btn" id="cAll">Todo</button>
    </div>`;

    const draw = () => {
      root.innerHTML = `
        ${App.pageHead('Consultas y reportes', 'Analizá ventas, stock, rentabilidad y movimientos', `
          <button class="btn" id="aiAdvisor" style="border-color:var(--accent);color:var(--accent)">✨ Asesoría IA</button>
          <button class="btn" id="expAll">⬆ Exportar todo a Excel</button>`)}
        <div class="tabs">
          ${[['ventas', 'Resumen de ventas'], ['productos', 'Productos más vendidos'], ['stock', 'Inventario y stock'],
             ['rentabilidad', 'Rentabilidad'], ['clientes', 'Clientes y deudas'], ['movimientos', 'Movimientos']].map(([id, l]) => `<button class="tab ${tab === id ? 'active' : ''}" data-t="${id}">${l}</button>`).join('')}
        </div>
        <div id="reportBody"></div>`;
      root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
      const bindFilters = () => {
        root.querySelector('#cDesde').onchange = e => { desde = e.target.value; draw(); };
        root.querySelector('#cHasta').onchange = e => { hasta = e.target.value; draw(); };
        root.querySelector('#cMes').onclick = () => { desde = new Date(new Date().setDate(1)).toISOString().slice(0, 10); hasta = U.today(); draw(); };
        root.querySelector('#cAll').onclick = () => { desde = ''; hasta = ''; draw(); };
      };
      const body = root.querySelector('#reportBody');
      if (tab === 'ventas') reportVentas(body, bindFilters);
      else if (tab === 'productos') reportProductos(body, bindFilters);
      else if (tab === 'stock') reportStock(body);
      else if (tab === 'rentabilidad') reportRentabilidad(body);
      else if (tab === 'clientes') reportClientes(body);
      else reportMovimientos(body);

      root.querySelector('#aiAdvisor').onclick = () => AIUI.showInsights();
      root.querySelector('#expAll').onclick = () => U.exportXLSX(`reportes-${U.today()}.xlsx`, {
        Ventas: DB.all('sales').filter(s => inRange(s.date)).map(s => ({ Numero: s.number, Fecha: U.date(s.date, true), Cliente: s.customerName, Total: s.total, Pago: Sales.payLabel(s), Detalle_pago: Sales.paymentsOf(s).map(p => p.method + ' ' + p.amount).join(' + '), Estado: s.status })),
        Productos: DB.all('products').map(p => ({ Codigo: p.code, Nombre: p.name, Stock: p.stock, Costo: p.cost, Precio: p.price, Categoria: DB.categoryName(p.category) })),
        Clientes: DB.all('customers').map(c => ({ Nombre: c.name, DNI: c.dni, Telefono: c.phone, Saldo: c.balance })),
        Movimientos: DB.all('movements').slice(0, 1000).map(m => ({ Fecha: U.date(m.date, true), Producto: m.productName, Cantidad: m.qty, Motivo: m.reason }))
      });
    };

    const reportVentas = (b, bind) => {
      const sales = DB.all('sales').filter(s => inRange(s.date) && s.status !== 'cancelled');
      const total = sales.reduce((a, s) => a + U.n(s.total), 0);
      const cost = sales.reduce((a, s) => a + s.items.reduce((x, i) => x + U.n(i.cost) * Math.abs(U.n(i.qty)), 0), 0);
      const pay = {};
      sales.forEach(s => Sales.paymentsOf(s).forEach(p => { pay[p.method] = (pay[p.method] || 0) + p.amount; }));
      b.innerHTML = `${filters()}
        <div class="grid g4" style="margin-bottom:16px">
          <div class="kpi blue"><div class="k-ico">💵</div><div class="k-label">Facturación</div><div class="k-value" style="font-size:21px">${U.money(total)}</div></div>
          <div class="kpi green"><div class="k-ico">🧾</div><div class="k-label">Ventas</div><div class="k-value">${sales.length}</div></div>
          <div class="kpi purple"><div class="k-ico">📊</div><div class="k-label">Ticket promedio</div><div class="k-value" style="font-size:21px">${U.money(sales.length ? total / sales.length : 0)}</div></div>
          <div class="kpi amber"><div class="k-ico">💹</div><div class="k-label">Ganancia bruta</div><div class="k-value" style="font-size:21px">${U.money(total - cost)}</div></div>
        </div>
        <div class="grid g2">
          <div class="card"><div class="card-head"><h2>Ventas por forma de pago</h2></div><div class="card-body">
            ${Object.entries(pay).sort((a, c) => c[1] - a[1]).map(([k, v]) => `<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px"><b>${U.esc(k)}</b><span>${U.money(v)} · ${total ? ((v / total) * 100).toFixed(1) : 0}%</span></div><div class="bar"><i style="width:${total ? (v / total) * 100 : 0}%"></i></div></div>`).join('') || '<p class="muted">Sin datos</p>'}
          </div></div>
          <div class="card"><div class="card-head"><h2>Ventas por día</h2></div><div class="card-body"><div class="table-wrap scroll"><table><thead><tr><th>Fecha</th><th class="num">Ventas</th><th class="num">Total</th></tr></thead><tbody>
            ${Object.entries(sales.reduce((a, s) => { const d = (s.date || '').slice(0, 10); a[d] = a[d] || { c: 0, t: 0 }; a[d].c++; a[d].t += U.n(s.total); return a; }, {})).sort((a, c) => c[0].localeCompare(a[0])).slice(0, 30).map(([d, v]) => `<tr><td>${U.date(d)}</td><td class="num">${v.c}</td><td class="num"><b>${U.money(v.t)}</b></td></tr>`).join('') || `<tr><td colspan="3">${App.empty('📊', 'Sin datos', 'No hay ventas en el período')}</td></tr>`}
          </tbody></table></div></div></div>
        </div>`;
      bind();
    };

    const reportProductos = (b, bind) => {
      const sales = DB.all('sales').filter(s => inRange(s.date) && s.status !== 'cancelled' && s.type !== 'devolucion');
      const agg = {};
      sales.forEach(s => s.items.forEach(i => {
        if (!i.productId) i.productId = 'x_' + U.normalize(i.name);
        agg[i.productId] = agg[i.productId] || { name: i.name, qty: 0, total: 0, cost: 0 };
        agg[i.productId].qty += U.n(i.qty); agg[i.productId].total += Sales.line(i); agg[i.productId].cost += U.n(i.qty) * U.n(i.cost);
      }));
      const rows = Object.values(agg).sort((a, c) => c.qty - a.qty);
      b.innerHTML = `${filters()}<div class="card"><div class="card-head"><h2>Productos más vendidos</h2><div class="right"><button class="btn sm" id="expProd">⬆ Excel</button></div></div>
        <div class="table-wrap"><table><thead><tr><th>#</th><th>Producto</th><th class="num">Unidades</th><th class="num">Facturado</th><th class="num">Ganancia</th><th class="num">Margen</th></tr></thead><tbody>
        ${rows.slice(0, 100).map((r, x) => `<tr><td>${x + 1}</td><td><b>${U.esc(r.name)}</b></td><td class="num">${U.dec(r.qty)}</td><td class="num">${U.money(r.total)}</td><td class="num">${U.money(r.total - r.cost)}</td><td class="num">${r.total ? ((r.total - r.cost) / r.total * 100).toFixed(1) : 0}%</td></tr>`).join('') || `<tr><td colspan="6">${App.empty('📈', 'Sin datos', 'No hay ventas en el período')}</td></tr>`}
        </tbody></table></div></div>`;
      bind();
      b.querySelector('#expProd').onclick = () => U.exportCSV(`productos-vendidos-${U.today()}.csv`, [['Producto', 'Unidades', 'Facturado', 'Ganancia'], ...rows.map(r => [r.name, r.qty, r.total, r.total - r.cost])]);
    };

    const reportStock = (b) => {
      const prods = DB.all('products').sort((a, c) => a.name.localeCompare(c.name));
      const total = prods.reduce((a, p) => a + U.n(p.stock) * U.n(p.cost), 0);
      const low = prods.filter(p => U.n(p.stock) <= U.n(p.minStock));
      b.innerHTML = `<div class="grid g3" style="margin-bottom:16px">
        <div class="kpi blue"><div class="k-ico">📦</div><div class="k-label">Productos</div><div class="k-value">${prods.length}</div></div>
        <div class="kpi purple"><div class="k-ico">💰</div><div class="k-label">Valor de inventario</div><div class="k-value" style="font-size:21px">${U.money(total)}</div></div>
        <div class="kpi red"><div class="k-ico">⚠️</div><div class="k-label">Stock bajo</div><div class="k-value">${low.length}</div></div>
      </div>
      <div class="card"><div class="card-head"><h2>Inventario actual</h2><div class="right"><button class="btn sm" id="expStk">⬆ Excel</button></div></div>
      <div class="table-wrap scroll"><table><thead><tr><th>Código</th><th>Producto</th><th>Categoría</th><th class="num">Stock</th><th class="num">Mínimo</th><th class="num">Costo</th><th class="num">Valor</th></tr></thead><tbody>
      ${prods.map(p => `<tr><td class="mono">${U.esc(p.code)}</td><td>${U.esc(p.name)}</td><td>${U.esc(DB.categoryName(p.category))}</td><td class="num">${U.n(p.stock) <= U.n(p.minStock) ? `<span class="badge red">${U.dec(p.stock)}</span>` : U.dec(p.stock)}</td><td class="num">${U.dec(p.minStock)}</td><td class="num">${U.money(p.cost)}</td><td class="num"><b>${U.money(U.n(p.stock) * U.n(p.cost))}</b></td></tr>`).join('')}
      </tbody></table></div></div>`;
      b.querySelector('#expStk').onclick = () => U.exportXLSX('inventario.xlsx', { Inventario: prods.map(p => ({ Codigo: p.code, Producto: p.name, Categoria: DB.categoryName(p.category), Stock: p.stock, Minimo: p.minStock, Costo: p.cost, Valor: U.n(p.stock) * U.n(p.cost) })) });
    };

    const reportRentabilidad = (b) => {
      const rows = DB.all('products').map(p => {
        const c = U.n(p.cost), pr = U.n(p.price);
        return { p, gan: pr - c, margen: pr ? (pr - c) / pr * 100 : 0, mark: c ? (pr - c) / c * 100 : 0 };
      }).sort((a, c) => c.margen - a.margen);
      b.innerHTML = `<div class="card"><div class="card-head"><h2>Márgenes por producto</h2><div class="right"><span class="badge">Margen promedio ${rows.length ? U.dec(rows.reduce((a, r) => a + r.margen, 0) / rows.length, 1) : 0}%</span></div></div>
        <div class="table-wrap scroll"><table><thead><tr><th>Producto</th><th class="num">Costo</th><th class="num">Precio</th><th class="num">Ganancia</th><th class="num">Margen</th><th class="num">Mark-up</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td>${U.esc(r.p.name)}</td><td class="num">${U.money(r.p.cost)}</td><td class="num">${U.money(r.p.price)}</td><td class="num">${U.money(r.gan)}</td><td class="num"><span class="badge ${r.margen < 20 ? 'red' : r.margen < 35 ? 'amber' : 'green'}">${U.dec(r.margen, 1)}%</span></td><td class="num">${U.dec(r.mark, 1)}%</td></tr>`).join('')}
        </tbody></table></div></div>`;
    };

    const reportClientes = (b) => {
      const cs = DB.all('customers');
      b.innerHTML = `<div class="card"><div class="card-head"><h2>Clientes y saldos</h2><div class="right"><button class="btn sm" id="expCli">⬆ Excel</button></div></div>
        <div class="table-wrap"><table><thead><tr><th>Cliente</th><th>DNI/CUIT</th><th>Teléfono</th><th class="num">Compras</th><th class="num">Total comprado</th><th class="num">Saldo</th></tr></thead><tbody>
        ${cs.map(c => {
          const ss = DB.all('sales').filter(s => s.customerId === c.id && s.status !== 'cancelled');
          return `<tr><td><b>${U.esc(c.name)}</b></td><td>${U.esc(c.dni || c.cuit || '-')}</td><td>${U.esc(c.phone || '-')}</td><td class="num">${ss.length}</td><td class="num">${U.money(ss.reduce((a, s) => a + U.n(s.total), 0))}</td><td class="num">${U.n(c.balance) > 0 ? `<span class="badge amber">${U.money(c.balance)}</span>` : U.money(c.balance)}</td></tr>`;
        }).join('')}
        </tbody></table></div></div>`;
      b.querySelector('#expCli').onclick = () => U.exportXLSX('clientes.xlsx', { Clientes: cs.map(c => ({ Nombre: c.name, DNI: c.dni, CUIT: c.cuit, Telefono: c.phone, Email: c.email, Saldo: c.balance })) });
    };

    const reportMovimientos = (b) => {
      const ms = DB.all('movements').slice(0, 300);
      b.innerHTML = `<div class="card"><div class="card-head"><h2>Movimientos de stock</h2><div class="right"><button class="btn sm" id="expMov">⬆ Excel</button></div></div>
        <div class="table-wrap scroll"><table><thead><tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th class="num">Cantidad</th><th class="num">Stock final</th><th>Motivo</th></tr></thead><tbody>
        ${ms.map(m => `<tr><td>${U.date(m.date, true)}</td><td>${U.esc(m.productName)}</td><td>${m.qty > 0 ? '<span class="badge green">Entrada</span>' : '<span class="badge red">Salida</span>'}</td><td class="num">${U.dec(m.qty)}</td><td class="num">${U.dec(m.after)}</td><td>${U.esc(m.reason)}</td></tr>`).join('') || `<tr><td colspan="6">${App.empty('📋', 'Sin movimientos', 'Las ventas y compras generan movimientos automáticamente')}</td></tr>`}
        </tbody></table></div></div>`;
      b.querySelector('#expMov').onclick = () => U.exportXLSX('movimientos.xlsx', { Movimientos: ms.map(m => ({ Fecha: U.date(m.date, true), Producto: m.productName, Cantidad: m.qty, StockFinal: m.after, Motivo: m.reason })) });
    };

    draw();
  }
});

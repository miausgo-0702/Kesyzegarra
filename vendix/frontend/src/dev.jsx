// Solo para `npm run dev`: muestra el panel con datos de ejemplo y los estilos reales de VendiX
import '../../app/css/styles.css';
import '../../app/css/tema-vidrio.css';
import { mount } from './main.jsx';
import { modeloEjemplo } from './dashboard/ejemplo.js';

document.documentElement.dataset.tema = 'vidrio';
mount(document.getElementById('root'), 'dashboard', { modelo: modeloEjemplo(), onGo: (id) => console.log('ir a', id) });

// Solo para `npm run dev`: muestra los componentes con los estilos reales de VendiX
import '../../app/css/styles.css';
import { mount } from './main.jsx';

mount(document.getElementById('root'), 'reels');

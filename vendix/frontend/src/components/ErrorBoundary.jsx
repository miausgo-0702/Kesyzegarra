import { Component } from 'react';

/* Si un componente React falla, se muestra este aviso en su lugar
   y el resto de VendiX (venta, caja, stock) sigue funcionando. */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
    this.retry = () => this.setState({ error: null });
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Queda en la consola del navegador (F12) para diagnosticar
    console.error('[VendiX UI]', error, info && info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="vx-error" role="alert">
        <strong>Esta sección no se pudo mostrar.</strong>
        <p>El resto del sistema sigue funcionando. Detalle: {String(this.state.error.message || this.state.error)}</p>
        <button type="button" className="btn sm" onClick={this.retry}>Reintentar</button>
      </div>
    );
  }
}

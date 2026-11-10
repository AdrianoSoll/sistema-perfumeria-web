import { ReportesComponent } from '../components/reportes/reportes';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { PosComponent } from '../components/pos/pos';
import { PerfumeService } from '../perfume';
import { VentaService, VentaDTO, DetalleVentaDTO } from '../services/venta';
import { AuthService } from '../services/auth';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [PosComponent, ReportesComponent, CommonModule, FormsModule],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css']
})
export class DashboardComponent implements OnInit {
  vistaActual: string = 'pos'; 
  
  perfumes: any[] = []; 
  perfumesPaginados: any[] = []; 
  perfumesMostrados: any[] = []; 
  
  nuevoPerfume: any = { 
    nombre: '',
    marca: '',
    categoria: '',
    presentacion: '',
    stock: null,
    precioCompra: null,
    precioVenta: null
  };

  terminoBusqueda: string = '';
  
  paginaActual: number = 0;
  tamanioPagina: number = 5; 
  totalPaginas: number = 0;
  totalElementos: number = 0;
  rolUsuario: string = '';

  // --- VARIABLES PARA ADMINISTRAR DECANTS (ADMIN) ---
  perfumeDecantSeleccionadoId: number | null = null;
  decantForm: any = {
    id: null,
    nombre: '',
    marca: '',
    categoria: '',
    presentacion: '',
    stock: 0,
    precioCompra: 0,
    precioVenta: 0,
    stockDecant: 0,
    precioDecant3ml: null,
    precioDecant5ml: null,
    precioDecant10ml: null
  };

  // --- VARIABLES PARA VENTA DE DECANTS (CAJERO Y ADMIN) ---
  busquedaVentaDecant: string = '';
  categoriaFiltroDecant: string = 'Todas';
  carritoDecants: any[] = [];
  metodoPagoDecant: string = 'Efectivo';
  metodosPago: string[] = ['Efectivo', 'Yape', 'Plin', 'Transferencia', 'Tarjeta'];
  totalVentaDecant: number = 0;

  constructor(
    private perfumeService: PerfumeService,
    private ventaService: VentaService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.rolUsuario = localStorage.getItem('rol') || '';
    this.cargarPerfumes();
  }

  get esAdmin(): boolean {
    return this.rolUsuario === 'ROLE_ADMIN' || this.rolUsuario === 'ADMIN'; 
  }

  cambiarVista(vista: string): void {
    this.vistaActual = vista;
    this.cargarPerfumes();
  }

  logout(): void {
    this.authService.cerrarSesion();
    localStorage.removeItem('rol');
    this.router.navigate(['/login']);
  }

  cargarPerfumes(): void {
    this.perfumeService.obtenerPerfumes().subscribe(datos => {
      this.perfumes = datos;
      if (this.perfumeDecantSeleccionadoId) {
        const actualizado = this.perfumes.find(p => p.id === Number(this.perfumeDecantSeleccionadoId));
        if (actualizado) {
          this.decantForm = { ...actualizado };
        }
      }
    });
    if (this.esAdmin) {
      this.cargarPaginaInventario(this.paginaActual);
    }
  }

  cargarPaginaInventario(pageIndex: number): void {
    if (pageIndex < 0 || (this.totalPaginas > 0 && pageIndex >= this.totalPaginas)) return;
    
    this.perfumeService.obtenerPerfumesPaginados(pageIndex, this.tamanioPagina).subscribe({
      next: (response) => {
        this.perfumesPaginados = response.content; 
        this.paginaActual = response.number;
        this.totalPaginas = response.totalPages;
        this.totalElementos = response.totalElements;
        
        this.aplicarFiltro(); 
      },
      error: (err) => console.error('Error al cargar inventario paginado', err)
    });
  }

  aplicarFiltro(): void {
    if (!this.terminoBusqueda) {
      this.perfumesMostrados = [...this.perfumesPaginados];
    } else {
      const termino = this.terminoBusqueda.toLowerCase();
      this.perfumesMostrados = this.perfumesPaginados.filter(perfume => 
        perfume.nombre.toLowerCase().includes(termino) ||
        perfume.marca.toLowerCase().includes(termino) ||
        (perfume.categoria && perfume.categoria.toLowerCase().includes(termino)) 
      );
    }
  }

  paginaSiguiente(event?: Event): void {
    if (event) event.preventDefault();
    this.cargarPaginaInventario(this.paginaActual + 1);
  }

  paginaAnterior(event?: Event): void {
    if (event) event.preventDefault();
    this.cargarPaginaInventario(this.paginaActual - 1);
  }

  cargarParaEditar(perfume: any): void {
    this.nuevoPerfume = { ...perfume };

    if (this.nuevoPerfume.presentacion) {
      this.nuevoPerfume.presentacion = this.nuevoPerfume.presentacion
        .toString()
        .replace(/ml/gi, '')
        .trim();
    }
  }

  guardarPerfume(): void {
    if (this.nuevoPerfume.presentacion !== null && this.nuevoPerfume.presentacion !== '') {
      const numeroLimpio = this.nuevoPerfume.presentacion.toString().replace(/ml/gi, '').trim();
      this.nuevoPerfume.presentacion = `${numeroLimpio}ml`;
    }

    if (this.nuevoPerfume.id) {
      this.perfumeService.actualizarPerfume(this.nuevoPerfume.id, this.nuevoPerfume).subscribe(() => {
        this.cargarPerfumes(); 
        this.limpiarFormulario();
      });
    } else {
      this.perfumeService.crearPerfume(this.nuevoPerfume).subscribe(() => {
        this.paginaActual = 0;
        this.cargarPerfumes(); 
        this.limpiarFormulario();
      });
    }
  }

  eliminarPerfume(id: number | undefined): void {
    if (id !== undefined && confirm('¿Estás seguro de eliminar este perfume?')) {
      this.perfumeService.eliminarPerfume(id).subscribe({
        next: () => {
          this.cargarPerfumes(); 
        },
        error: (err) => {
          console.error('Error al eliminar:', err);
          alert('Error al eliminar');
        }
      });
    }
  }

  limpiarFormulario(): void {
    this.nuevoPerfume = {
      nombre: '',
      marca: '',
      categoria: '',
      presentacion: '',
      stock: null,
      precioCompra: null,
      precioVenta: null
    };
  }

  // =========================================================================
  // LÓGICA PESTAÑA: ADMINISTRAR DECANTS (SOLO ADMIN)
  // =========================================================================

  get perfumesEnGestionDecant(): any[] {
    return this.perfumes.filter(p => 
      (p.stockDecant && p.stockDecant > 0) || 
      p.precioDecant3ml || p.precioDecant5ml || p.precioDecant10ml
    );
  }

  alSeleccionarPerfumeDecant(): void {
    const encontrado = this.perfumes.find(p => p.id === Number(this.perfumeDecantSeleccionadoId));
    if (encontrado) {
      this.decantForm = { ...encontrado };
    }
  }

  seleccionarParaConfigurarDecant(perfume: any): void {
    this.perfumeDecantSeleccionadoId = perfume.id;
    this.decantForm = { ...perfume };
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  obtenerMlDePresentacion(presentacion: string): number {
    if (!presentacion) return 100;
    const num = parseInt(presentacion.toString().replace(/ml/gi, '').trim(), 10);
    return isNaN(num) || num <= 0 ? 100 : num;
  }

  sugerirPreciosRentables(): void {
    if (!this.decantForm.id) return;
    const mlBotella = this.obtenerMlDePresentacion(this.decantForm.presentacion);
    const precioBaseBotella = this.decantForm.precioVenta || 200;
    const precioPorMl = precioBaseBotella / mlBotella;

    this.decantForm.precioDecant3ml = Math.ceil((precioPorMl * 3 * 1.45) + 3);
    this.decantForm.precioDecant5ml = Math.ceil((precioPorMl * 5 * 1.35) + 3);
    this.decantForm.precioDecant10ml = Math.ceil((precioPorMl * 10 * 1.25) + 4);
  }

  calcularIngresoEstimadoDecants(perfume: any): number {
    const mlUtiles = Math.round(this.obtenerMlDePresentacion(perfume.presentacion) * 0.95);
    if (perfume.precioDecant5ml && perfume.precioDecant5ml > 0) {
      return Math.round((mlUtiles / 5) * perfume.precioDecant5ml);
    }
    if (perfume.precioDecant10ml && perfume.precioDecant10ml > 0) {
      return Math.round((mlUtiles / 10) * perfume.precioDecant10ml);
    }
    if (perfume.precioDecant3ml && perfume.precioDecant3ml > 0) {
      return Math.round((mlUtiles / 3) * perfume.precioDecant3ml);
    }
    return 0;
  }

  guardarConfiguracionDecant(): void {
    if (!this.decantForm.id) {
      alert('Primero selecciona un perfume de la lista.');
      return;
    }

    this.perfumeService.actualizarPerfume(this.decantForm.id, this.decantForm).subscribe({
      next: () => {
        alert(`Precios y configuración de decants guardados para ${this.decantForm.nombre}.`);
        this.cargarPerfumes();
      },
      error: (err) => {
        console.error('Error al guardar configuración de decants:', err);
        alert('Error al guardar los precios de decants.');
      }
    });
  }

  abrirBotellaParaDecant(perfume: any): void {
    if (perfume.stock <= 0) {
      alert('No hay botellas selladas en stock para abrir.');
      return;
    }

    const mlTotales = this.obtenerMlDePresentacion(perfume.presentacion);
    const merma = Math.max(3, Math.floor(mlTotales * 0.05));
    const mlUtiles = mlTotales - merma;

    if (confirm(`¿Abrir 1 botella sellada de ${perfume.nombre} (${perfume.presentacion})?\n\n• Se descontará 1 botella del inventario.\n• Se sumarán +${mlUtiles} ml útiles al tanque de decants (${merma} ml reservados por merma/evaporación).`)) {
      this.perfumeService.abrirBotellaParaDecant(perfume.id).subscribe({
        next: (actualizado) => {
          this.perfumeDecantSeleccionadoId = actualizado.id!;
          this.decantForm = { ...actualizado };
          this.cargarPerfumes();
          alert(`¡Botella abierta! Ahora tienes ${actualizado.stockDecant} ml disponibles de ${actualizado.nombre}.`);
        },
        error: (err) => {
          console.error('Error al abrir botella', err);
          alert('Hubo un problema al abrir la botella.');
        }
      });
    }
  }

  // =========================================================================
  // LÓGICA PESTAÑA: VENTA DE DECANTS (CAJERO Y ADMIN)
  // =========================================================================

  get perfumesDisponiblesParaVentaDecant(): any[] {
    const termino = this.busquedaVentaDecant.toLowerCase().trim();

    return this.perfumes.filter(p => {
      const estaAbierto = p.stockDecant && p.stockDecant > 0;
      if (!estaAbierto) return false;

      const coincideTexto = !termino ||
        (p.nombre && p.nombre.toLowerCase().includes(termino)) ||
        (p.marca && p.marca.toLowerCase().includes(termino)) ||
        (p.categoria && p.categoria.toLowerCase().includes(termino));

      const coincideCat = this.categoriaFiltroDecant === 'Todas' ||
        (p.categoria && p.categoria.toLowerCase() === this.categoriaFiltroDecant.toLowerCase());

      return coincideTexto && coincideCat;
    });
  }

  obtenerMlEnCarrito(perfumeId: number): number {
    return this.carritoDecants
      .filter(item => item.perfume.id === perfumeId)
      .reduce((acc, item) => acc + (item.mlDecant * item.cantidad), 0);
  }

  obtenerMlRestantes(perfume: any): number {
    const enTanque = perfume.stockDecant || 0;
    return Math.max(0, enTanque - this.obtenerMlEnCarrito(perfume.id));
  }

  agregarDecantAlCarrito(perfume: any, ml: number, precio: number | null): void {
    if (!precio || precio <= 0) {
      alert(`Este decant de ${ml}ml aún no tiene precio configurado por el Administrador.`);
      return;
    }

    const mlLibres = this.obtenerMlRestantes(perfume);
    if (mlLibres < ml) {
      alert(`Mililitros insuficientes. Solo quedan ${mlLibres} ml libres de ${perfume.nombre}.`);
      return;
    }

    const existente = this.carritoDecants.find(
      item => item.perfume.id === perfume.id && item.mlDecant === ml
    );

    if (existente) {
      existente.cantidad++;
      existente.subtotal = existente.cantidad * existente.precioUnitario;
    } else {
      this.carritoDecants.push({
        perfume: perfume,
        mlDecant: ml,
        cantidad: 1,
        precioUnitario: precio,
        subtotal: precio
      });
    }
    this.actualizarTotalDecants();
  }

  eliminarDecantDelCarrito(index: number): void {
    this.carritoDecants.splice(index, 1);
    this.actualizarTotalDecants();
  }

  actualizarTotalDecants(): void {
    this.totalVentaDecant = this.carritoDecants.reduce((acc, item) => acc + item.subtotal, 0);
  }

  procesarVentaDecants(): void {
    if (this.carritoDecants.length === 0) return;

    const detalles: DetalleVentaDTO[] = this.carritoDecants.map(item => ({
      perfume: { id: item.perfume.id },
      cantidad: item.cantidad,
      mlDecant: item.mlDecant
    }));

    const nuevaVenta: VentaDTO = {
      metodoPago: this.metodoPagoDecant,
      detalles: detalles
    };

    this.ventaService.registrarVenta(nuevaVenta).subscribe({
      next: (respuesta) => {
        this.carritoDecants = [];
        this.actualizarTotalDecants();
        this.cargarPerfumes();

        this.ventaService.descargarTicketPdf(respuesta.id).subscribe({
          next: (pdfBlob) => {
            const url = window.URL.createObjectURL(pdfBlob);
            const enlace = document.createElement('a');
            enlace.href = url;
            enlace.download = `Comprobante_Decant_N${respuesta.id}.pdf`;
            enlace.click();
            window.URL.revokeObjectURL(url);
            alert(`Venta de Decant N° ${respuesta.id} procesada exitosamente. Descargando ticket...`);
          },
          error: () => {
            alert(`Venta N° ${respuesta.id} registrada, pero hubo un problema al generar el PDF.`);
          }
        });
      },
      error: (err) => {
        console.error(err);
        alert(err.error || 'Error al procesar la venta de decants.');
      }
    });
  }
}
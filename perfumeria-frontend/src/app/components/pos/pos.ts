import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms'; // <-- IMPORTANTE PARA EL BUSCADOR
import { VentaService, VentaDTO, DetalleVentaDTO } from '../../services/venta';
import { PerfumeService } from '../../perfume'; 

@Component({
  selector: 'app-pos',
  standalone: true,
  imports: [CommonModule, FormsModule], // <-- FormsModule agregado
  templateUrl: './pos.html',
  styleUrls: ['./pos.css']
})
export class PosComponent implements OnInit {
  
  perfumesDisponibles: any[] = []; 
  perfumesFiltrados: any[] = []; // Lista que se muestra en pantalla
  carrito: any[] = []; 

  // Variables para el buscador y filtro de categorías
  terminoBusqueda: string = '';
  categoriaSeleccionada: string = 'Todas';

  metodoPagoSeleccionado: string = 'Efectivo';
  metodosPago: string[] = ['Efectivo', 'Yape', 'Plin', 'Transferencia', 'Tarjeta'];
  totalCalculado: number = 0;

  constructor(
    private ventaService: VentaService,
    private perfumeService: PerfumeService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.cargarCatalogo();
  }

  cargarCatalogo(): void {
    this.perfumeService.obtenerPerfumes().subscribe({
      next: (datos) => {
        console.log("Perfumes recibidos en el POS:", datos);
        this.perfumesDisponibles = datos;
        this.filtrarCatalogo(); // Inicializa la lista filtrada
        this.cdr.detectChanges(); // Forzar la detección de cambios
      },
      error: (err) => {
        console.error('Error al conectar POS con la base de datos', err);
      }
    });
  }

  // Filtra por texto (nombre, marca o categoría) y por botón de categoría
  filtrarCatalogo(): void {
    const termino = this.terminoBusqueda.toLowerCase().trim();

    this.perfumesFiltrados = this.perfumesDisponibles.filter(perfume => {
      const coincideTexto =
        !termino ||
        (perfume.nombre && perfume.nombre.toLowerCase().includes(termino)) ||
        (perfume.marca && perfume.marca.toLowerCase().includes(termino)) ||
        (perfume.categoria && perfume.categoria.toLowerCase().includes(termino));

      const coincideCategoria =
        this.categoriaSeleccionada === 'Todas' ||
        (perfume.categoria && perfume.categoria.toLowerCase() === this.categoriaSeleccionada.toLowerCase());

      return coincideTexto && coincideCategoria;
    });
  }

  seleccionarCategoria(categoria: string): void {
    this.categoriaSeleccionada = categoria;
    this.filtrarCatalogo();
  }

  agregarAlCarrito(perfume: any): void {
    const itemExistente = this.carrito.find(item => item.perfume.id === perfume.id);
    
    if (itemExistente) {
      if (itemExistente.cantidad < perfume.stock) {
        itemExistente.cantidad++;
        itemExistente.subtotal = itemExistente.cantidad * perfume.precioVenta;
      } else {
        alert('No hay suficiente stock disponible');
      }
    } else {
      this.carrito.push({
        perfume: perfume,
        cantidad: 1,
        precioUnitario: perfume.precioVenta,
        subtotal: perfume.precioVenta
      });
    }
    this.actualizarTotal();
  }

  eliminarDelCarrito(index: number): void {
    this.carrito.splice(index, 1);
    this.actualizarTotal();
  }

  actualizarTotal(): void {
    this.totalCalculado = this.carrito.reduce((acc, item) => acc + item.subtotal, 0);
  }

  procesarVenta(): void {
    if (this.carrito.length === 0) {
      alert('El carrito está vacío');
      return; 
    }

    const detallesVenta: DetalleVentaDTO[] = this.carrito.map(item => ({
      perfume: { id: item.perfume.id },
      cantidad: item.cantidad
    }));

    const nuevaVenta: VentaDTO = {
      metodoPago: this.metodoPagoSeleccionado,
      detalles: detallesVenta
    };

    this.ventaService.registrarVenta(nuevaVenta).subscribe({
      next: (respuesta) => {
        // 1. Limpiamos la pantalla y actualizamos el inventario visualmente
        this.carrito = [];
        this.actualizarTotal();
        this.cargarCatalogo();

        // 2. Solicitamos el PDF usando el ID generado por el backend
        this.ventaService.descargarTicketPdf(respuesta.id).subscribe({
          next: (pdfBlob) => {
            // Creamos un enlace invisible en memoria para forzar la descarga del PDF
            const url = window.URL.createObjectURL(pdfBlob);
            const enlace = document.createElement('a');
            enlace.href = url;
            enlace.download = `Comprobante_Venta_N${respuesta.id}.pdf`;
            enlace.click();
            window.URL.revokeObjectURL(url); // Limpiamos la memoria
            
            alert(`Venta N° ${respuesta.id} procesada exitosamente. Descargando ticket...`);
          },
          error: (err) => {
            console.error("Error al descargar el PDF", err);
            alert(`Venta ${respuesta.id} registrada, pero hubo un problema al generar el PDF.`);
          }
        });
      },
      error: (err) => {
        alert('Error al procesar la venta en el servidor');
        console.error(err);
      }
    });
  }
}
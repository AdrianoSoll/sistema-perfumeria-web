import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VentaService } from '../../services/venta';
import { EstadisticasComponent } from '../estadisticas/estadisticas';

@Component({
  selector: 'app-reportes',
  standalone: true,
  imports: [CommonModule, FormsModule, EstadisticasComponent],
  templateUrl: './reportes.html',
  styleUrls: ['./reportes.css']
})
export class ReportesComponent implements OnInit {
  ventas: any[] = [];
  totalRecaudado: number = 0;

  // Cierre de caja desglosado
  totalEfectivo: number = 0;
  totalYapePlin: number = 0;
  totalTarjeta: number = 0;

  // Filtros de fecha
  fechaInicio: string = '';
  fechaFin: string = '';

  // Variables para la Automatización de Auditoría y Cierre por Correo
  correoAuditoria: string = '';
  enviandoCorreo: boolean = false;
  ultimoResultadoAuditoria: any = null;

  constructor(private ventaService: VentaService) {}

  ngOnInit(): void {
    const hoy = new Date();
    const fechaFormat = hoy.toISOString().split('T')[0];
    this.fechaInicio = fechaFormat;
    this.fechaFin = fechaFormat;

    this.filtrarPorFechas();
  }

  filtrarPorFechas(): void {
    if (!this.fechaInicio || !this.fechaFin) {
      alert('Por favor selecciona ambas fechas.');
      return;
    }

    const inicio = `${this.fechaInicio}T00:00:00`;
    const fin = `${this.fechaFin}T23:59:59`;

    this.ventaService.obtenerVentasPorFecha(inicio, fin).subscribe({
      next: (datos) => {
        this.ventas = datos;
        this.calcularTotales();
      },
      error: (err) => console.error('Error al filtrar ventas', err)
    });
  }

  cargarTodas(): void {
    this.fechaInicio = '';
    this.fechaFin = '';
    
    this.ventaService.obtenerVentas().subscribe({
      next: (datos) => {
        this.ventas = datos;
        this.calcularTotales();
      },
      error: (err) => console.error('Error al cargar historial', err)
    });
  }

  calcularTotales(): void {
    this.totalRecaudado = 0;
    this.totalEfectivo = 0;
    this.totalYapePlin = 0;
    this.totalTarjeta = 0;

    this.ventas.forEach(venta => {
      this.totalRecaudado += venta.total;
      const metodo = venta.metodoPago?.toUpperCase();

      if (metodo === 'EFECTIVO') {
        this.totalEfectivo += venta.total;
      } else if (metodo === 'YAPE' || metodo === 'PLIN') {
        this.totalYapePlin += venta.total;
      } else if (metodo === 'TARJETA' || metodo === 'TRANSFERENCIA') {
        this.totalTarjeta += venta.total;
      }
    });
  }

  descargarComprobante(id: number): void {
    this.ventaService.descargarTicketPdf(id).subscribe({
      next: (pdfBlob) => {
        const url = window.URL.createObjectURL(pdfBlob);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = `Comprobante_Venta_N${id}.pdf`;
        enlace.click();
        window.URL.revokeObjectURL(url);
      },
      error: (err) => console.error('Error al descargar el PDF', err)
    });
  }

  // Dispara la auditoría automática (arqueo, purga de mermas < 3ml, stock crítico y envío de Acta PDF por correo)
  dispararAuditoriaCorreo(): void {
    this.enviandoCorreo = true;
    this.ventaService.ejecutarAuditoriaPorCorreo(this.correoAuditoria).subscribe({
      next: (res) => {
        this.enviandoCorreo = false;
        this.ultimoResultadoAuditoria = res;
        alert(`¡Auditoría completada con éxito!\nSe envió el Acta de Cierre en PDF al correo: ${res.correoEnviadoA}`);
      },
      error: (err) => {
        this.enviandoCorreo = false;
        console.error('Error al ejecutar la auditoría por correo:', err);
        alert('Hubo un problema al enviar el correo. Verifica la configuración SMTP en application.properties.');
      }
    });
  }
}
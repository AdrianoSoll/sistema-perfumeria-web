package com.universidad.perfumeria.service;

import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.universidad.perfumeria.model.DetalleVenta;
import com.universidad.perfumeria.model.Perfume;
import com.universidad.perfumeria.model.Venta;
import com.universidad.perfumeria.repository.PerfumeRepository;
import com.universidad.perfumeria.repository.VentaRepository;
import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class AuditoriaCorreoService {

    @Autowired
    private VentaRepository ventaRepository;

    @Autowired
    private PerfumeRepository perfumeRepository;

    @Autowired
    private JavaMailSender mailSender;

    @Value("${spring.mail.username}")
    private String correoRemitente;

    // 1. AUTOMATIZACIÓN PROGRAMADA: Se ejecuta solo todos los días a las 10:00 PM (22:00:00)
    @Scheduled(cron = "0 0 22 * * *")
    @Transactional
    public void ejecutarCierreNocturnoProgramado() {
        System.out.println("[CRON] Ejecutando Cierre de Caja y Auditoría Nocturna Automática...");
        ejecutarAuditoriaYEnviarCorreo(correoRemitente);
    }

    // 2. MOTOR CENTRAL DE AUDITORÍA (Llamado por el Cron a las 10 PM o desde Angular en vivo)
    @Transactional
    public Map<String, Object> ejecutarAuditoriaYEnviarCorreo(String correoDestino) {
        String destinatarioFinal = (correoDestino != null && !correoDestino.isBlank())
                ? correoDestino.trim()
                : correoRemitente;

        LocalDate hoy = LocalDate.now();
        LocalDateTime inicioDia = hoy.atStartOfDay();
        LocalDateTime finDia = hoy.atTime(23, 59, 59);

        // A. Arqueo de ventas y cálculo de Ganancia Neta
        List<Venta> ventasHoy = ventaRepository.findByFechaBetween(inicioDia, finDia);
        double totalRecaudado = 0.0;
        double totalEfectivo = 0.0;
        double totalYapePlin = 0.0;
        double totalTarjeta = 0.0;
        double costoTotalMercaderia = 0.0;

        for (Venta v : ventasHoy) {
            double montoVenta = v.getTotal() != null ? v.getTotal() : 0.0;
            totalRecaudado += montoVenta;

            String metodo = v.getMetodoPago() != null ? v.getMetodoPago().toUpperCase() : "";
            if (metodo.equals("EFECTIVO")) {
                totalEfectivo += montoVenta;
            } else if (metodo.equals("YAPE") || metodo.equals("PLIN")) {
                totalYapePlin += montoVenta;
            } else {
                totalTarjeta += montoVenta;
            }

            // Calcular costo aproximado de los productos vendidos para obtener la utilidad neta
            if (v.getDetalles() != null) {
                for (DetalleVenta det : v.getDetalles()) {
                    Perfume p = det.getPerfume();
                    if (p != null && p.getPrecioCompra() != null && p.getPrecioVenta() != null) {
                        // Si el precio unitario cobrado es menor al precio de la botella, fue venta de Decant
                        if (det.getPrecioUnitario() < p.getPrecioVenta() * 0.6) {
                            double ratioCosto = p.getPrecioCompra() / p.getPrecioVenta();
                            costoTotalMercaderia += (det.getSubtotal() * ratioCosto * 0.75);
                        } else {
                            costoTotalMercaderia += (p.getPrecioCompra() * det.getCantidad());
                        }
                    }
                }
            }
        }

        double gananciaNeta = Math.max(0.0, totalRecaudado - costoTotalMercaderia);

        // B. Purga automática de saldos muertos de Decants (< 3ml) y detección de Stock Crítico (<= 2 un.)
        List<Perfume> todosLosPerfumes = perfumeRepository.findAll();
        List<String> mermasLiquidadas = new ArrayList<>();
        List<Perfume> stockCritico = new ArrayList<>();
        int mlTotalesPurgados = 0;

        for (Perfume p : todosLosPerfumes) {
            if (Boolean.TRUE.equals(p.getActivo())) {
                // Saneamiento de residuos invendibles en tanque de decants (1ml o 2ml)
                int mlActuales = p.getStockDecant() != null ? p.getStockDecant() : 0;
                if (mlActuales > 0 && mlActuales < 3) {
                    mlTotalesPurgados += mlActuales;
                    mermasLiquidadas.add(p.getNombre() + " (" + mlActuales + " ml residuales liquidados a 0 ml)");
                    p.setStockDecant(0);
                    perfumeRepository.save(p);
                }

                // Alerta de quiebre de stock en botellas selladas
                int stockBotellas = p.getStock() != null ? p.getStock() : 0;
                if (stockBotellas <= 2) {
                    stockCritico.add(p);
                }
            }
        }

        // C. Generar PDF de Auditoría y Enviar Correo Electrónico
        try {
            byte[] pdfBytes = generarPdfActaCierre(
                    hoy, ventasHoy.size(), totalRecaudado, gananciaNeta,
                    totalEfectivo, totalYapePlin, totalTarjeta,
                    mermasLiquidadas, stockCritico
            );

            enviarCorreoConAdjunto(
                    destinatarioFinal, hoy, ventasHoy.size(),
                    totalRecaudado, gananciaNeta, totalEfectivo,
                    totalYapePlin, totalTarjeta, mermasLiquidadas,
                    stockCritico, pdfBytes
            );
        } catch (Exception e) {
            throw new RuntimeException("Error al enviar el correo de auditoría: " + e.getMessage(), e);
        }

        // D. Devolver resumen a Angular para mostrarlo en pantalla
        Map<String, Object> respuesta = new HashMap<>();
        respuesta.put("fecha", hoy.toString());
        respuesta.put("correoEnviadoA", destinatarioFinal);
        respuesta.put("cantidadVentas", ventasHoy.size());
        respuesta.put("totalRecaudado", totalRecaudado);
        respuesta.put("gananciaNeta", gananciaNeta);
        respuesta.put("mlPurgados", mlTotalesPurgados);
        respuesta.put("alertasStock", stockCritico.size());
        return respuesta;
    }

    private void enviarCorreoConAdjunto(
            String destino, LocalDate fecha, int cantVentas,
            double totalRecaudado, double gananciaNeta,
            double efectivo, double yapePlin, double tarjeta,
            List<String> mermasLiquidadas, List<Perfume> stockCritico,
            byte[] pdfBytes) throws Exception {

        MimeMessage mensaje = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(mensaje, true, "UTF-8");

        String fechaStr = fecha.format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
        helper.setFrom(correoRemitente);
        helper.setTo(destino);
        helper.setSubject("Acta de Cierre de Caja y Auditoría Automática - " + fechaStr);

        StringBuilder html = new StringBuilder();
        html.append("<div style='font-family: Arial, sans-serif; max-width: 620px; margin: auto; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;'>");
        html.append("<div style='background-color: #2e1a33; color: #d49a3a; padding: 20px; text-align: center;'>");
        html.append("<h2 style='margin: 0;'>Reporte de Auditoría y Cierre de Caja</h2>");
        html.append("<p style='color: #f4f2f6; margin: 5px 0 0 0;'>Fecha de corte: ").append(fechaStr).append("</p>");
        html.append("</div>");

        html.append("<div style='padding: 20px; color: #1f1a24;'>");
        html.append("<h3>1. Resumen Financiero del Día</h3>");
        html.append("<ul>");
        html.append("<li><strong>Operaciones registradas:</strong> ").append(cantVentas).append(" ventas</li>");
        html.append("<li><strong>Ingreso Bruto Total:</strong> S/ ").append(String.format("%.2f", totalRecaudado)).append("</li>");
        html.append("<li><strong style='color: #059669;'>Ganancia Neta Estimada:</strong> S/ ").append(String.format("%.2f", gananciaNeta)).append("</li>");
        html.append("<li><strong>Desglose:</strong> Efectivo: S/ ").append(String.format("%.2f", efectivo))
            .append(" | Yape/Plin: S/ ").append(String.format("%.2f", yapePlin))
            .append(" | Tarjetas/Transf.: S/ ").append(String.format("%.2f", tarjeta)).append("</li>");
        html.append("</ul>");

        html.append("<h3>2. Saneamiento Automático de Mermas (Decants)</h3>");
        if (mermasLiquidadas.isEmpty()) {
            html.append("<p style='color: #065f46;'>✔ Ningún tanque de decants presentó residuos invendibles (&lt; 3ml).</p>");
        } else {
            html.append("<ul>");
            for (String m : mermasLiquidadas) {
                html.append("<li>").append(m).append("</li>");
            }
            html.append("</ul>");
        }

        html.append("<h3>3. Alertas de Reposición (Stock Crítico &le; 2 botellas)</h3>");
        if (stockCritico.isEmpty()) {
            html.append("<p style='color: #065f46;'>✔ Todo el catálogo cuenta con stock saludable.</p>");
        } else {
            html.append("<ul>");
            for (Perfume p : stockCritico) {
                html.append("<li><strong>").append(p.getNombre()).append(" (").append(p.getMarca()).append(")</strong>: Quedan ")
                    .append(p.getStock()).append(" un. | Costo reposición: S/ ").append(p.getPrecioCompra()).append(" c/u</li>");
            }
            html.append("</ul>");
        }

        html.append("<p style='margin-top: 20px; font-size: 12px; color: #675e6e;'>Se adjunta el Acta Oficial en formato PDF generada automáticamente por el servidor.</p>");
        html.append("</div></div>");

        helper.setText(html.toString(), true);
        helper.addAttachment("Acta_Cierre_" + fecha.toString() + ".pdf", new ByteArrayResource(pdfBytes));

        mailSender.send(mensaje);
    }

    private byte[] generarPdfActaCierre(
            LocalDate fecha, int cantVentas, double totalRecaudado,
            double gananciaNeta, double efectivo, double yapePlin, double tarjeta,
            List<String> mermasLiquidadas, List<Perfume> stockCritico) throws Exception {

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document document = new Document(PageSize.A4);
        PdfWriter.getInstance(document, out);
        document.open();

        Font fontTitulo = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18, Color.BLACK);
        Paragraph titulo = new Paragraph("ACTA DE CIERRE DE CAJA Y AUDITORÍA NOCTURNA", fontTitulo);
        titulo.setAlignment(Element.ALIGN_CENTER);
        document.add(titulo);
        document.add(new Paragraph("Fecha de generación: " + fecha.toString()));
        document.add(new Paragraph(" "));

        PdfPTable tablaFinanzas = new PdfPTable(2);
        tablaFinanzas.setWidthPercentage(100);
        tablaFinanzas.addCell("Total de Ventas Procesadas");
        tablaFinanzas.addCell(cantVentas + " operaciones");
        tablaFinanzas.addCell("Ingreso Bruto Total");
        tablaFinanzas.addCell("S/ " + String.format("%.2f", totalRecaudado));
        tablaFinanzas.addCell("Ganancia Neta Real Estimada");
        tablaFinanzas.addCell("S/ " + String.format("%.2f", gananciaNeta));
        tablaFinanzas.addCell("Efectivo en Caja");
        tablaFinanzas.addCell("S/ " + String.format("%.2f", efectivo));
        tablaFinanzas.addCell("Yape / Plin");
        tablaFinanzas.addCell("S/ " + String.format("%.2f", yapePlin));
        tablaFinanzas.addCell("Tarjetas / Transferencias");
        tablaFinanzas.addCell("S/ " + String.format("%.2f", tarjeta));
        document.add(tablaFinanzas);
        document.add(new Paragraph(" "));

        Font fontSub = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 13, Color.DARK_GRAY);
        document.add(new Paragraph("Saneamiento de Mermas en Decants:", fontSub));
        if (mermasLiquidadas.isEmpty()) {
            document.add(new Paragraph("Sin residuos menores a 3ml por purgar."));
        } else {
            for (String m : mermasLiquidadas) {
                document.add(new Paragraph("• " + m));
            }
        }
        document.add(new Paragraph(" "));

        document.add(new Paragraph("Perfumes en Stock Crítico (Reposición Urgente):", fontSub));
        if (stockCritico.isEmpty()) {
            document.add(new Paragraph("Sin alertas de stock crítico."));
        } else {
            PdfPTable tablaStock = new PdfPTable(3);
            tablaStock.setWidthPercentage(100);
            String[] headers = {"Perfume", "Stock Actual", "Costo Compra Unit."};
            for (String h : headers) {
                PdfPCell cell = new PdfPCell(new Phrase(h, FontFactory.getFont(FontFactory.HELVETICA_BOLD)));
                cell.setBackgroundColor(Color.LIGHT_GRAY);
                tablaStock.addCell(cell);
            }
            for (Perfume p : stockCritico) {
                tablaStock.addCell(p.getNombre() + " - " + p.getMarca());
                tablaStock.addCell(p.getStock() + " un.");
                tablaStock.addCell("S/ " + p.getPrecioCompra());
            }
            document.add(tablaStock);
        }

        document.close();
        return out.toByteArray();
    }
}
package com.universidad.perfumeria.controller;

import com.universidad.perfumeria.model.Perfume;
import com.universidad.perfumeria.service.PerfumeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/perfumes")
@CrossOrigin(origins = "http://localhost:4200")
public class PerfumeController {

    @Autowired
    private PerfumeService perfumeService;

    // Endpoint original (Usado por el Punto de Venta)
    @GetMapping
    public List<Perfume> obtenerPerfumes() {
        return perfumeService.obtenerTodosActivos();
    }

    // NUEVO ENDPOINT: Paginado (Usado por la tabla de Inventario)
    // Ejemplo de uso: /api/perfumes/page?page=0&size=5
    @GetMapping("/page")
    @PreAuthorize("hasRole('ADMIN')")
    public Page<Perfume> obtenerPerfumesPaginados(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "5") int size) {
        return perfumeService.obtenerTodosPaginados(page, size);
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public Perfume crearPerfume(@RequestBody Perfume perfume) {
        return perfumeService.guardar(perfume);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Perfume> actualizarPerfume(@PathVariable Long id, @RequestBody Perfume detallesPerfume) {
        return perfumeService.obtenerPorId(id)
                .map(perfumeExistente -> {
                    perfumeExistente.setNombre(detallesPerfume.getNombre());
                    perfumeExistente.setMarca(detallesPerfume.getMarca());
                    perfumeExistente.setCategoria(detallesPerfume.getCategoria());
                    perfumeExistente.setPresentacion(detallesPerfume.getPresentacion());
                    perfumeExistente.setStock(detallesPerfume.getStock());
                    perfumeExistente.setPrecioCompra(detallesPerfume.getPrecioCompra());
                    perfumeExistente.setPrecioVenta(detallesPerfume.getPrecioVenta());

                    // Guardar configuración y precios de Decants
                    perfumeExistente.setStockDecant(detallesPerfume.getStockDecant() != null ? detallesPerfume.getStockDecant() : 0);
                    perfumeExistente.setPrecioDecant3ml(detallesPerfume.getPrecioDecant3ml());
                    perfumeExistente.setPrecioDecant5ml(detallesPerfume.getPrecioDecant5ml());
                    perfumeExistente.setPrecioDecant10ml(detallesPerfume.getPrecioDecant10ml());

                    Perfume actualizado = perfumeService.guardar(perfumeExistente);
                    return ResponseEntity.ok(actualizado);
                }).orElse(ResponseEntity.notFound().build());
    }

    // Endpoint para transformar 1 botella sellada en mililitros para Decant
    @PutMapping("/{id}/abrir-decant")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Perfume> abrirBotellaParaDecant(@PathVariable Long id) {
        return perfumeService.obtenerPorId(id).map(perfume -> {
            if (perfume.getStock() > 0) {
                // 1. Descontamos 1 botella física del stock
                perfume.setStock(perfume.getStock() - 1);
                
                // 2. Extraemos el número de la presentación (Ej: "100ml" -> 100)
                int mililitros = 100; // Valor por defecto
                try {
                    if (perfume.getPresentacion() != null) {
                        String numStr = perfume.getPresentacion().toLowerCase().replace("ml", "").trim();
                        mililitros = Integer.parseInt(numStr);
                    }
                } catch (Exception e) {
                    System.out.println("Error al leer ml, usando 100ml por defecto.");
                }
                
                // 3. Calculamos la merma (5% del total, mínimo 3ml de pérdida en el atomizador)
                int merma = (int) Math.max(3, mililitros * 0.05);
                int mililitrosUtiles = mililitros - merma;
                
                // 4. Sumamos el líquido útil al tanque de decants
                perfume.setStockDecant((perfume.getStockDecant() == null ? 0 : perfume.getStockDecant()) + mililitrosUtiles);
                
                Perfume actualizado = perfumeService.guardar(perfume);
                return ResponseEntity.ok(actualizado);
            } else {
                return ResponseEntity.badRequest().<Perfume>build(); // No hay stock para abrir
            }
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> eliminarPerfume(@PathVariable Long id) {
        return perfumeService.obtenerPorId(id)
                .map(perfume -> {
                    perfumeService.eliminar(id);
                    return ResponseEntity.ok().<Void>build();
                }).orElse(ResponseEntity.notFound().build());
    }
}
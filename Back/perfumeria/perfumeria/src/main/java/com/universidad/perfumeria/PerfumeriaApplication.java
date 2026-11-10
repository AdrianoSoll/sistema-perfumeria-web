package com.universidad.perfumeria;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling // <-- ACTIVA EL DEMONIO DE AUTOMATIZACIÓN EN SEGUNDO PLANO
public class PerfumeriaApplication {

	public static void main(String[] args) {
		SpringApplication.run(PerfumeriaApplication.class, args);
	}

}

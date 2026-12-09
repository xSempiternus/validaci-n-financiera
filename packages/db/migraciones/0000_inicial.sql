CREATE TABLE `corrida` (
	`id` text PRIMARY KEY NOT NULL,
	`encargo_id` text,
	`agente` text NOT NULL,
	`modelo` text NOT NULL,
	`entrada_sha256` text NOT NULL,
	`salida_json` text NOT NULL,
	`ts` text NOT NULL,
	FOREIGN KEY (`encargo_id`) REFERENCES `encargo`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `documento` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`tipo` text NOT NULL,
	`version` text,
	`paginas` integer NOT NULL,
	`sha256` text NOT NULL,
	`rol` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `documento_sha256_unique` ON `documento` (`sha256`);--> statement-breakpoint
CREATE TABLE `encargo` (
	`id` text PRIMARY KEY NOT NULL,
	`dominio` text NOT NULL,
	`marco_id` text NOT NULL,
	`documento_id` text NOT NULL,
	`creado` text NOT NULL,
	FOREIGN KEY (`marco_id`) REFERENCES `documento`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`documento_id`) REFERENCES `documento`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `evidencia` (
	`id` text PRIMARY KEY NOT NULL,
	`documento_id` text NOT NULL,
	`pagina` integer NOT NULL,
	`cita` text NOT NULL,
	`verificada` integer NOT NULL,
	`metodo` text NOT NULL,
	`motivo` text,
	`cajas_json` text,
	FOREIGN KEY (`documento_id`) REFERENCES `documento`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `hallazgo` (
	`id` text PRIMARY KEY NOT NULL,
	`encargo_id` text NOT NULL,
	`ambito` text NOT NULL,
	`prueba_id` text NOT NULL,
	`descripcion` text NOT NULL,
	`recomendacion` text NOT NULL,
	`severidad` text NOT NULL,
	`estado` text DEFAULT 'borrador' NOT NULL,
	`aprobado_por` text,
	`aprobado_en` text,
	FOREIGN KEY (`encargo_id`) REFERENCES `encargo`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `hallazgo_evidencia` (
	`hallazgo_id` text NOT NULL,
	`evidencia_id` text NOT NULL,
	PRIMARY KEY(`hallazgo_id`, `evidencia_id`),
	FOREIGN KEY (`hallazgo_id`) REFERENCES `hallazgo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`evidencia_id`) REFERENCES `evidencia`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `pagina` (
	`id` text PRIMARY KEY NOT NULL,
	`documento_id` text NOT NULL,
	`n` integer NOT NULL,
	`texto` text NOT NULL,
	`fragmentos_json` text NOT NULL,
	FOREIGN KEY (`documento_id`) REFERENCES `documento`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `prueba_plan` (
	`id` text PRIMARY KEY NOT NULL,
	`encargo_id` text NOT NULL,
	`nombre` text NOT NULL,
	`aplica` integer NOT NULL,
	`estado` text NOT NULL,
	`documentada_en` text,
	FOREIGN KEY (`encargo_id`) REFERENCES `encargo`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `requisito` (
	`id` text PRIMARY KEY NOT NULL,
	`encargo_id` text NOT NULL,
	`seccion` text NOT NULL,
	`texto` text NOT NULL,
	`que_revisar` text NOT NULL,
	`familia` text NOT NULL,
	`evidencia_marco_id` text,
	FOREIGN KEY (`encargo_id`) REFERENCES `encargo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`evidencia_marco_id`) REFERENCES `evidencia`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `supuesto` (
	`id` text PRIMARY KEY NOT NULL,
	`encargo_id` text NOT NULL,
	`etapa` text NOT NULL,
	`que_falta` text NOT NULL,
	`supuesto_usado` text NOT NULL,
	`por_que` text NOT NULL,
	`alternativa` text NOT NULL,
	`efecto` text NOT NULL,
	FOREIGN KEY (`encargo_id`) REFERENCES `encargo`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `veredicto` (
	`requisito_id` text PRIMARY KEY NOT NULL,
	`cumple` text NOT NULL,
	`observacion` text NOT NULL,
	`busqueda_ausencia` text,
	FOREIGN KEY (`requisito_id`) REFERENCES `requisito`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `veredicto_evidencia` (
	`requisito_id` text NOT NULL,
	`evidencia_id` text NOT NULL,
	PRIMARY KEY(`requisito_id`, `evidencia_id`),
	FOREIGN KEY (`requisito_id`) REFERENCES `veredicto`(`requisito_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`evidencia_id`) REFERENCES `evidencia`(`id`) ON UPDATE no action ON DELETE no action
);

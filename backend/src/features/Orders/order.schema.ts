import { z } from "zod";
import { transfer_status as PrismaStatus } from "../../generated/prisma/enums";

const CreateBody = z.object({
    user_id: z.string().guid({
      message: "Ingrese un ID de usuario válido",
    }),
    date_arrived: z.coerce.date(),
    date_received: z.coerce.date(),
    origin_agency_id: z.string().guid({
      message: "Ingrese un ID de agencia válido",
    }),
    destination_agency_id: z.string().guid({
      message: "Ingrese un ID de agencia válido",
    }),
    description: z.string(),
    amount: z.number().nonnegative({
      message: "El monto enviado no puede ser negativo",
    }),
    status: z.optional(
      z.enum(PrismaStatus, {
        error: () => ({ message: "El estado seleccionado no es válido" }),
      }),
    ),
    // Un envío se crea junto con sus paquetes (al menos uno), de forma atómica.
    packages: z
      .array(
        z.object({
          description: z.string().min(1, {
            message: "Describe el contenido del paquete.",
          }),
          weight_kg: z.number().positive({
            message: "El peso debe ser mayor que cero.",
          }),
          contact_id: z.string().guid({
            message: "Ingrese un ID de contacto válido",
          }),
          dimensions: z.optional(z.string()),
        }),
      )
      .min(1, { message: "Un envío debe incluir al menos un paquete." }),
  });

export const ORIGIN_DEST_MESSAGE =
  "La agencia de origen y el destino deben ser distintas.";
export const DATES_MESSAGE =
  "La fecha de llegada no puede ser anterior a la fecha de recepción.";

export const CreateOrderSchema = z.object({
  body: CreateBody.refine((b) => b.origin_agency_id !== b.destination_agency_id, {
    message: ORIGIN_DEST_MESSAGE,
    path: ["destination_agency_id"],
  }).refine((b) => b.date_arrived >= b.date_received, {
    message: DATES_MESSAGE,
    path: ["date_arrived"],
  }),
});

// Actualización parcial: todos los campos son opcionales y no admite `packages`.
export const UpdateOrderSchema = z.object({
  body: z.object({
    user_id: CreateBody.shape.user_id.optional(),
    date_arrived: z.coerce.date().optional(),
    date_received: z.coerce.date().optional(),
    origin_agency_id: CreateBody.shape.origin_agency_id.optional(),
    destination_agency_id:
      CreateBody.shape.destination_agency_id.optional(),
    description: z.string().optional(),
    amount: z
      .number()
      .nonnegative({ message: "El monto enviado no puede ser negativo" })
      .optional(),
    status: z.optional(
      z.enum(PrismaStatus, {
        error: () => ({ message: "El estado seleccionado no es válido" }),
      }),
    ),
  })
    .refine(
      (b) =>
        !b.origin_agency_id ||
        !b.destination_agency_id ||
        b.origin_agency_id !== b.destination_agency_id,
      { message: ORIGIN_DEST_MESSAGE, path: ["destination_agency_id"] },
    )
    .refine(
      (b) => !b.date_arrived || !b.date_received || b.date_arrived >= b.date_received,
      { message: DATES_MESSAGE, path: ["date_arrived"] },
    ),
});

export type CreateOrderBody = z.infer<typeof CreateOrderSchema>["body"];

export type UpdateOrderBody = z.infer<typeof UpdateOrderSchema>["body"];

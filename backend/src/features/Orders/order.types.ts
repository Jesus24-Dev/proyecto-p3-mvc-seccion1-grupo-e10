/**
 * 
 * model orders {
  id String @id @default(uuid())
  date_arrived DateTime
  date_received DateTime
  description String
  amount Float
  status transfer_status @default(CREATED)

  //Relation with user
  user_id String
  user users @relation(fields: [user_id], references: [id])
  
  //Relation with Agencies
  origin_agency_id String
  origin_agency agencies @relation("OriginAgency", fields: [origin_agency_id], references: [id])
  
  destination_agency_id String
  destination_agency agencies @relation("DestinationAgency", fields: [destination_agency_id], references: [id])
}
 */

import type {orders as PrismaOrder, transfer_status as TransferStatus} from "../../generated/prisma/client";

export type OrderEntity = PrismaOrder;
export interface OrderResponse {
    id: string;
    user_id: string
    date_arrived: Date;
    date_received: Date;
    origin_agency_id: string;
    destination_agency_id: string
    description: string;
    amount: number;
    status: TransferStatus
    share_token: string | null
    /** Solo en el listado: destinatarios de los paquetes del envío. */
    packages?: { id: string; contact: { id: string; first_name: string; last_name: string } }[]
}


export interface ShareLinkResponse {
    share_token: string;
    url_path: string;
}

export interface PublicOrderPackage {
    tracking_code: string;
    description: string;
    status: string;
    weight_kg: number;
    image_url: string | null;
    last_event: { status: string; note: string; created_at: Date; agency_name: string | null } | null;
}

export interface PublicOrderResponse {
    status: TransferStatus;
    date_received: Date;
    date_arrived: Date;
    origin: { name: string; location: string };
    destination: { name: string; location: string };
    packages: PublicOrderPackage[];
}

import bcrypt from "bcrypt";
import { prisma } from "../../database/prisma";
import { userInformationSeedData } from "../../database/seeders/fixtures.js";
import {
  DEMO_CONTACT_PASSWORD,
  getDemoDataset,
} from "../../database/seeders/demo-data.js";

export async function seedUsersInformation() {
  const ownerEmails = userInformationSeedData.map((item) => item.userEmail);
  const owners = await prisma.users.findMany({
    where: {
      email: {
        in: ownerEmails,
      },
    },
    select: {
      id: true,
      email: true,
    },
  });

  const ownerByEmail = new Map(owners.map((owner) => [owner.email, owner.id]));

  // Resuelve el id de agencia por nombre (todo contacto pertenece a una).
  const agencies = await prisma.agencies.findMany({
    select: { id: true, name: true },
  });
  const agencyByName = new Map(agencies.map((a) => [a.name, a.id]));

  const seededUserInformation = [];

  for (const item of userInformationSeedData) {
    const ownerId = ownerByEmail.get(item.userEmail);

    if (!ownerId) {
      throw new Error(
        `Cannot seed user information for ${item.userEmail}: missing user.`,
      );
    }

    const agencyId = agencyByName.get(item.agencyName) ?? null;

    const seededInformation = await prisma.users_information.upsert({
      where: {
        user_id: ownerId,
      },
      update: {
        first_name: item.first_name,
        last_name: item.last_name,
        document_id: item.document_id,
        phone: item.phone,
        address: item.address,
        birthday: item.birthday,
        agency_id: agencyId,
      },
      create: {
        user_id: ownerId,
        first_name: item.first_name,
        last_name: item.last_name,
        document_id: item.document_id,
        phone: item.phone,
        address: item.address,
        birthday: item.birthday,
        agency_id: agencyId,
      },
      select: {
        id: true,
        user_id: true,
        first_name: true,
        last_name: true,
        address: true,
        birthday: true,
      },
    });

    seededUserInformation.push(seededInformation);
  }

  // Contactos de demostración (clientes con su cuenta), repartidos por agencia
  // y con fecha de alta distribuida en los últimos 6 meses.
  const passwordHash = await bcrypt.hash(DEMO_CONTACT_PASSWORD, 10);
  for (const contact of getDemoDataset().contacts.filter((c) => !c.isFixture)) {
    const agencyId = agencyByName.get(contact.agencyName);
    if (!agencyId) {
      throw new Error(
        `Cannot seed contact ${contact.email}: missing agency ${contact.agencyName}.`,
      );
    }
    const user = await prisma.users.upsert({
      where: { email: contact.email },
      update: { password: passwordHash, role: "USER", email_verified: true },
      create: {
        email: contact.email,
        password: passwordHash,
        role: "USER",
        email_verified: true,
      },
      select: { id: true },
    });
    const data = {
      first_name: contact.first_name,
      last_name: contact.last_name,
      document_id: contact.document_id,
      phone: contact.phone,
      address: contact.address,
      birthday: contact.birthday,
      created_at: contact.created_at,
      tags: contact.tags,
      deleted_at: null,
      agency_id: agencyId,
    };
    const seeded = await prisma.users_information.upsert({
      where: { user_id: user.id },
      update: data,
      create: { user_id: user.id, ...data },
      select: {
        id: true,
        user_id: true,
        first_name: true,
        last_name: true,
        address: true,
        birthday: true,
      },
    });
    seededUserInformation.push(seeded);
  }

  return seededUserInformation;
}

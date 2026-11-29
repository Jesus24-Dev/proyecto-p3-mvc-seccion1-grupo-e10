import { useMemo, useState, type FormEvent } from "react";
import {
  Building2,
  Check,
  Copy,
  MailCheck,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { usersApi } from "@/api";
import { UserAccessDialog } from "@/components/users/UserAccessDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { TableFilters } from "@/components/shared/TableFilters";
import { RolePill } from "@/components/shared/pills";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useMutationHandler, usePageData } from "@/hooks/usePageData";
import {
  useTableFilters,
  type TableFiltersConfig,
} from "@/hooks/useTableFilters";
import { TablePagination } from "@/components/shared/TablePagination";
import { usePagination } from "@/hooks/usePagination";
import { ariaSort, SortButton, useSortable } from "@/hooks/useSortable";
import { roleLabel, roles } from "@/lib/roles";
import type { User, UserRole } from "@/types";

type FormState = {
  email: string;
  password: string;
  role: UserRole;
};

const emptyForm: FormState = { email: "", password: "", role: "USER" };

export function UsersPage() {
  const { data: users, isLoading, error, reload } = usePageData(usersApi.list);
  const runMutation = useMutationHandler();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const [accessUser, setAccessUser] = useState<User | null>(null);
  const [createdInfo, setCreatedInfo] = useState<{
    email: string;
    link: string;
  } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  const allUsers = useMemo(() => users ?? [], [users]);
  const filterConfig = useMemo<TableFiltersConfig<User>>(
    () => ({
      searchPlaceholder: "Buscar por correo o rol",
      getSearchText: (user) => `${user.email} ${roleLabel(user.role)}`,
      facets: [
        {
          key: "rol",
          label: "Rol",
          getValues: (user) => user.role,
          options: roles.map((role) => ({
            value: role,
            label: roleLabel(role),
          })),
        },
      ],
    }),
    [],
  );
  const filters = useTableFilters(allUsers, filterConfig);
  const filteredUsers = filters.filtered;

  const {
    sorted: sortedUsers,
    sortKey,
    direction,
    toggle,
  } = useSortable(filteredUsers, {
    email: (user) => user.email,
    role: (user) => roleLabel(user.role),
  });

  const pagination = usePagination(sortedUsers, {
    resetKey: `${sortKey}:${direction}`,
  });

  function openCreate() {
    setEditingUser(null);
    setForm(emptyForm);
    setFormError(null);
    setIsFormOpen(true);
  }

  function openEdit(user: User) {
    setEditingUser(user);
    setForm({ email: user.email, password: "", role: user.role });
    setFormError(null);
    setIsFormOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);
    setFormError(null);

    let verificationToken: string | null = null;
    const failure = await runMutation(async () => {
      if (editingUser) {
        await usersApi.update(editingUser.id, {
          email: form.email,
          ...(form.password ? { password: form.password } : {}),
          role: form.role,
        });
      } else {
        const created = await usersApi.create(form);
        verificationToken = created.verification_token;
      }
    });

    setIsSaving(false);

    if (failure) {
      setFormError(failure);
      return;
    }

    setIsFormOpen(false);
    if (!editingUser && verificationToken) {
      // Envío de correo simulado: mostramos el enlace para compartirlo.
      setLinkCopied(false);
      setCreatedInfo({
        email: form.email,
        link: `${window.location.origin}/verify/${verificationToken}`,
      });
    }
    toast.success(
      editingUser
        ? "Usuario actualizado correctamente."
        : "Usuario creado. Envíale el enlace de verificación para que pueda iniciar sesión.",
    );
    void reload();
  }

  async function handleDelete() {
    if (!userToDelete) {
      return;
    }

    const failure = await runMutation(() => usersApi.remove(userToDelete.id));
    setUserToDelete(null);
    if (failure) {
      toast.error(failure);
    } else {
      toast.success("Usuario eliminado correctamente.");
    }
    void reload();
  }

  return (
    <>
      <PageHeader
        title="Usuarios"
        description="Cuentas con acceso al sistema: administradores del panel, operadores de sede y clientes."
      >
        <Button onClick={openCreate}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Crear usuario
        </Button>
      </PageHeader>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <TableFilters filters={filters} label="usuarios" />

      <Card className="py-0">
        <CardContent className="px-0">
          {isLoading ? (
            <div className="grid gap-3 p-6">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-11/12" />
              <Skeleton className="h-5 w-4/5" />
            </div>
          ) : filteredUsers.length === 0 ? (
            <EmptyState
              icon={Users}
              title={
                filters.isFiltering ? "Sin resultados" : "Aún no hay usuarios"
              }
              hint={
                filters.isFiltering
                  ? "Ningún usuario coincide con la búsqueda. Prueba con otro correo o rol."
                  : "Crea la primera cuenta para dar acceso al panel o asignar responsables."
              }
              action={
                filters.isFiltering ? undefined : (
                  <Button variant="outline" onClick={openCreate}>
                    <Plus data-icon="inline-start" aria-hidden="true" />
                    Crear usuario
                  </Button>
                )
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead
                      className="pl-6"
                      aria-sort={ariaSort("email", sortKey, direction)}
                    >
                      <SortButton
                        label="Correo"
                        columnKey="email"
                        sortKey={sortKey}
                        direction={direction}
                        onToggle={toggle}
                      />
                    </TableHead>
                    <TableHead aria-sort={ariaSort("role", sortKey, direction)}>
                      <SortButton
                        label="Rol"
                        columnKey="role"
                        sortKey={sortKey}
                        direction={direction}
                        onToggle={toggle}
                      />
                    </TableHead>
                    <TableHead className="hidden md:table-cell">ID</TableHead>
                    <TableHead className="w-32 pr-6 text-right">
                      Acciones
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagination.rows.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="pl-6 font-medium">
                        {user.email}
                      </TableCell>
                      <TableCell>
                        <RolePill role={user.role} />
                      </TableCell>
                      <TableCell className="hidden max-w-48 truncate font-mono text-xs text-muted-foreground md:table-cell">
                        {user.id}
                      </TableCell>
                      <TableCell className="pr-6 text-right">
                        <div className="inline-flex gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Accesos a subcuentas de ${user.email}`}
                            onClick={() => setAccessUser(user)}
                          >
                            <Building2 aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Editar ${user.email}`}
                            onClick={() => openEdit(user)}
                          >
                            <Pencil aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            aria-label={`Eliminar ${user.email}`}
                            onClick={() => setUserToDelete(user)}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePagination pagination={pagination} label="usuarios" />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingUser ? "Editar usuario" : "Crear usuario"}
            </DialogTitle>
            <DialogDescription>
              {editingUser
                ? "Actualiza el correo y define una nueva contraseña para la cuenta."
                : "La cuenta se crea sin verificar: al guardarla obtendrás un enlace de verificación para enviárselo al usuario."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="user-email">Correo electrónico</Label>
              <Input
                id="user-email"
                type="email"
                value={form.email}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    email: event.target.value,
                  }))
                }
                placeholder="operador@drlogistics.local"
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="user-password">
                {editingUser ? "Nueva contraseña" : "Contraseña"}
              </Label>
              <Input
                id="user-password"
                type="password"
                value={form.password}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    password: event.target.value,
                  }))
                }
                placeholder="Mínimo 8 caracteres, 1 mayúscula y 1 número"
                required={!editingUser}
              />
              {editingUser && (
                <p className="text-xs text-muted-foreground">
                  Déjala en blanco para mantener la contraseña actual.
                </p>
              )}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="user-role">Rol</Label>
              <Select
                items={roles.map((role) => ({
                  value: role,
                  label: roleLabel(role),
                }))}
                value={form.role}
                onValueChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    role: value as UserRole,
                  }))
                }
              >
                <SelectTrigger id="user-role" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((role) => (
                    <SelectItem key={role} value={role}>
                      {roleLabel(role)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {editingUser && (
                <p className="text-xs text-muted-foreground">
                  Cambia el rol global de la cuenta. El acceso por subcuenta se
                  gestiona en Agencias → Miembros.
                </p>
              )}
            </div>
            {formError && (
              <Alert variant="destructive">
                <AlertDescription className="whitespace-pre-line">
                  {formError}
                </AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsFormOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving
                  ? "Guardando…"
                  : editingUser
                    ? "Guardar cambios"
                    : "Crear usuario"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <UserAccessDialog user={accessUser} onClose={() => setAccessUser(null)} />

      <Dialog
        open={Boolean(createdInfo)}
        onOpenChange={(open) => !open && setCreatedInfo(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MailCheck className="size-5 text-primary" aria-hidden="true" />
              Enlace de verificación
            </DialogTitle>
            <DialogDescription>
              El envío de correo está simulado en esta entrega. Comparte este
              enlace con {createdInfo?.email} para que verifique su cuenta y
              pueda iniciar sesión.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-2">
            <code className="min-w-0 flex-1 truncate text-xs">
              {createdInfo?.link}
            </code>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (createdInfo) {
                  void navigator.clipboard?.writeText(createdInfo.link);
                  setLinkCopied(true);
                }
              }}
            >
              {linkCopied ? (
                <Check data-icon="inline-start" aria-hidden="true" />
              ) : (
                <Copy data-icon="inline-start" aria-hidden="true" />
              )}
              {linkCopied ? "Copiado" : "Copiar"}
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setCreatedInfo(null)}>Listo</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(userToDelete)}
        onOpenChange={(open) => !open && setUserToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este usuario?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará la cuenta {userToDelete?.email}. Esta acción no se
              puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => void handleDelete()}
            >
              Eliminar usuario
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

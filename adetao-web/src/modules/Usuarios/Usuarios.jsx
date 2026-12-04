import { useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { supabase } from "../../lib/supabase";
import "./Usuarios.css";

// Ajusta estos valores a tus enums user_role y record_status
const ROLES = [
  { valor: "administrador", etiqueta: "Administrador" },
  { valor: "profesor", etiqueta: "Profesor" },
  { valor: "usuario", etiqueta: "Arquero" },
];

const ESTADOS = [
  { valor: "activo", etiqueta: "Activo" },
  { valor: "inactivo", etiqueta: "Inactivo" },
];

const FORM_INICIAL = {
  nombre: "",
  correo: "",
  password: "",
  confirmar: "",
  rol: ROLES[ROLES.length - 1].valor,
  estado: "activo",
};

export default function CrearUsuario({ onCreado }) {
  const [form, setForm] = useState(FORM_INICIAL);
  const [verPassword, setVerPassword] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  const cambiar = (e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setError("");
    setExito("");
  };

  const validar = () => {
    if (form.nombre.trim().length < 3) return "Escribe el nombre completo.";
    if (!/^\S+@\S+\.\S+$/.test(form.correo.trim())) return "Escribe un correo válido.";
    if (form.password.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
    if (form.password !== form.confirmar) return "Las contraseñas no coinciden.";
    return "";
  };

  const manejarEnvio = async (e) => {
    e.preventDefault();
    const mensaje = validar();
    if (mensaje) return setError(mensaje);

    setCargando(true);
    setError("");
    setExito("");

    try {
      const correo = form.correo.trim().toLowerCase();

      // 1. Cliente temporal: así la sesión del administrador no se reemplaza
      const clienteTemporal = createClient(supabase.supabaseUrl, supabase.supabaseKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });

      // 2. Crear la cuenta en auth.users
      const { data: registro, error: errorAuth } = await clienteTemporal.auth.signUp({
        email: correo,
        password: form.password,
      });

      const yaExiste =
        errorAuth?.message?.toLowerCase().includes("registered") ||
        registro?.user?.identities?.length === 0;

      if (yaExiste) {
        setError("Ese correo ya está registrado.");
        return;
      }

      if (errorAuth || !registro?.user) {
        setError("No se pudo crear la cuenta. Inténtalo de nuevo.");
        return;
      }

      // 3. Crear el perfil con el mismo id, usando la sesión del administrador
      const { data: perfil, error: errorPerfil } = await supabase
        .from("perfiles")
        .insert({
          id: registro.user.id,
          nombre: form.nombre.trim(),
          correo,
          rol: form.rol,
          estado: form.estado,
        })
        .select()
        .single();

      if (errorPerfil) {
        console.error(errorPerfil);
        setError(
          "La cuenta se creó, pero no se pudo guardar el perfil. Revisa los permisos de la tabla perfiles."
        );
        return;
      }

      setExito(`Usuario ${form.nombre.trim()} creado correctamente.`);
      setForm(FORM_INICIAL);
      onCreado?.(perfil);
    } catch {
      setError("No pudimos conectarnos. Revisa tu internet e inténtalo de nuevo.");
    } finally {
      setCargando(false);
    }
  };

  const tipoPassword = verPassword ? "text" : "password";

  return (
    <form className="crear" onSubmit={manejarEnvio} noValidate>
      <header className="crear__encabezado">
        <h2 className="crear__titulo">Crear usuario</h2>
        <p className="crear__sub">
          La persona podrá iniciar sesión con este correo y contraseña.
        </p>
      </header>

      <div className="crear__grid">
        <div className="campo campo--ancho">
          <label htmlFor="nombre">Nombre completo</label>
          <input
            id="nombre"
            name="nombre"
            type="text"
            autoComplete="off"
            placeholder="María Fernández Rojas"
            value={form.nombre}
            onChange={cambiar}
            required
          />
        </div>

        <div className="campo campo--ancho">
          <label htmlFor="correo">Correo electrónico</label>
          <input
            id="correo"
            name="correo"
            type="email"
            autoComplete="off"
            placeholder="nombre@club.com"
            value={form.correo}
            onChange={cambiar}
            required
          />
        </div>

        <div className="campo">
          <label htmlFor="password">Contraseña</label>
          <input
            id="password"
            name="password"
            type={tipoPassword}
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
            value={form.password}
            onChange={cambiar}
            required
          />
        </div>

        <div className="campo">
          <label htmlFor="confirmar">Confirmar contraseña</label>
          <input
            id="confirmar"
            name="confirmar"
            type={tipoPassword}
            autoComplete="new-password"
            placeholder="Repite la contraseña"
            value={form.confirmar}
            onChange={cambiar}
            required
          />
        </div>

        <div className="campo campo--ancho">
          <button
            type="button"
            className="crear__toggle"
            onClick={() => setVerPassword((v) => !v)}
            aria-pressed={verPassword}
          >
            {verPassword ? "Ocultar contraseñas" : "Mostrar contraseñas"}
          </button>
        </div>

        <div className="campo">
          <label htmlFor="rol">Rol</label>
          <select id="rol" name="rol" value={form.rol} onChange={cambiar}>
            {ROLES.map((r) => (
              <option key={r.valor} value={r.valor}>
                {r.etiqueta}
              </option>
            ))}
          </select>
        </div>

        <div className="campo">
          <label htmlFor="estado">Estado</label>
          <select id="estado" name="estado" value={form.estado} onChange={cambiar}>
            {ESTADOS.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.etiqueta}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <p className="crear__mensaje crear__mensaje--error" role="alert">
          {error}
        </p>
      )}
      {exito && (
        <p className="crear__mensaje crear__mensaje--exito" role="status">
          {exito}
        </p>
      )}

      <button type="submit" className="crear__boton" disabled={cargando}>
        {cargando ? "Creando usuario…" : "Crear usuario"}
      </button>
    </form>
  );
}
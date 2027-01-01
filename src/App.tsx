import { useAuth } from './hooks/useAuth'

function App() {
  const { user, loading, error, isAuthenticated } = useAuth()

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-12 col-md-8 col-lg-6">
          <div className="card shadow-sm text-center">
            <div className="card-body p-4">
              <h1 className="card-title h3 mb-3">Gestor de Biblioteca Personal</h1>
              <p className="card-text text-secondary">
                Punto de partida de la aplicación. Las funcionalidades de la
                biblioteca se añadirán en próximas issues.
              </p>

              {error && (
                <div className="alert alert-danger text-start mt-3 mb-0" role="alert">
                  {error}
                </div>
              )}

              {loading && !error && (
                <div className="d-flex align-items-center justify-content-center gap-2 mt-3">
                  <div className="spinner-border spinner-border-sm" role="status">
                    <span className="visually-hidden">Comprobando sesión…</span>
                  </div>
                  <span className="text-secondary">Comprobando sesión…</span>
                </div>
              )}

              {!loading && !error && isAuthenticated && user && (
                <div className="mt-3">
                  <span className="badge text-bg-success mb-2">Sesión iniciada</span>
                  <p className="mb-0 text-secondary">{user.email ?? user.uid}</p>
                </div>
              )}

              {!loading && !error && !isAuthenticated && (
                <div className="alert alert-warning mt-3 mb-0" role="alert">
                  Sesión no iniciada. El login completo llegará en una próxima
                  issue.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default App
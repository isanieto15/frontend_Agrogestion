import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as Agro from '../services/agroData'
import { loginUser, requestPasswordReset, verifyResetCode, recoverPassword } from '../services/authApi'
import { setSession, setAccessToken } from '../services/authSession'
import { fetchPasswordResetAvailability } from '../services/emailConfigService'
import ModalCloseButton from '../components/ModalCloseButton.jsx'
import { normalizeRole } from '../utils/normalizeRole'
import '../styles/login.css'

function PasswordVisibilityToggle({ visible, label, onToggle }) {
  const action = visible ? 'Ocultar' : 'Mostrar'

  return (
    <button
      type="button"
      className="toggle-password"
      aria-label={`${action} ${label}`}
      title={`${action} ${label}`}
      onClick={onToggle}
    >
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {visible ? (
          <>
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
            <line x1="1" y1="1" x2="23" y2="23" />
          </>
        ) : (
          <>
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </>
        )}
      </svg>
    </button>
  )
}

export default function Login() {
  const navigate = useNavigate()

  useEffect(() => {
    const root = document.documentElement
    root.classList.remove('dark-mode')

    return () => {
      if (localStorage.getItem('darkModeEnabled') === 'true') {
        root.classList.add('dark-mode')
      }
    }
  }, [])

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [showResetModal, setShowResetModal] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetLoginEmail, setResetLoginEmail] = useState('')
  const [resetError, setResetError] = useState('')
  const [resetSuccess, setResetSuccess] = useState('')
  const [resetStep, setResetStep] = useState('email')
  const [enteredCode, setEnteredCode] = useState('')
  const [codeSentAt, setCodeSentAt] = useState(null)
  const [isSendingCode, setIsSendingCode] = useState(false)
  const [isVerifyingCode, setIsVerifyingCode] = useState(false)
  const [isResettingPassword, setIsResettingPassword] = useState(false)
  const [resetPassword, setResetPassword] = useState('')
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState('')
  const [showResetPassword, setShowResetPassword] = useState(false)
  const [showResetPasswordConfirm, setShowResetPasswordConfirm] = useState(false)
  const [codeValidMessage, setCodeValidMessage] = useState('')
  const [resetEmailAvailable, setResetEmailAvailable] = useState(null)

  useEffect(() => {
    let active = true
    fetchPasswordResetAvailability().then((result) => {
      if (active) setResetEmailAvailable(Boolean(result.available))
    })
    return () => {
      active = false
    }
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsLoading(true)

    const trimmedEmail = email.trim()
    const loginPassword = password

    if (!trimmedEmail) {
      window.alert('Ingrese el correo electrónico.')
      setIsLoading(false)
      return
    }

    if (!loginPassword.trim()) {
      window.alert('Ingrese la contraseña.')
      setIsLoading(false)
      return
    }

    const result = await loginUser(trimmedEmail.toLowerCase(), loginPassword)

    if (result.success) {
      const { id, email: userEmail, nombre, apellidos = '', role: rawRole, accessToken } = result.data
      const role = normalizeRole(rawRole) || 'worker'

      // Guardar el access token en memoria
      if (accessToken) {
        setAccessToken(accessToken)
      }

      const sessionData = { id, email: userEmail, nombre, apellidos, role }
      if (role === 'worker') {
        const trabajador = Agro.getTrabajadorByEmail(userEmail)
        if (trabajador) {
          sessionData.workerKey = trabajador.key
        }
      }

      // Establecer sección principal al iniciar sesión
      if (role === 'admin') {
        localStorage.setItem('activeSection', 'dashboard')
      } else {
        localStorage.setItem('workerActiveSection', 'inicio')
      }

      setSession(sessionData)
      navigate(role === 'admin' ? '/admin' : '/worker', { replace: true })
    } else {
      window.alert(result.message || 'Credenciales no válidas. Intente nuevamente.')
    }

    setIsLoading(false)
  }

  const handleOpenResetModal = (e) => {
    e.preventDefault()
    setShowResetModal(true)
    setResetEmail(email.trim().toLowerCase())
    setResetLoginEmail('')
    setResetError('')
    setResetSuccess('')
    setResetStep('email')
    setEnteredCode('')
    setCodeSentAt(null)
    setCodeValidMessage('')
    setResetPassword('')
    setResetPasswordConfirm('')
    setShowResetPassword(false)
    setShowResetPasswordConfirm(false)
  }

  const handleCloseResetModal = () => {
    setShowResetModal(false)
    setResetError('')
    setResetSuccess('')
    setResetLoginEmail('')
    setCodeValidMessage('')
    setResetPassword('')
    setResetPasswordConfirm('')
    setShowResetPassword(false)
    setShowResetPasswordConfirm(false)
  }

  const handleSendResetCode = async () => {
    setResetError('')
    setResetSuccess('')
    setCodeValidMessage('')

    if (!resetEmail.trim()) {
      setResetError('Por favor ingresa tu correo electrónico.')
      return
    }

    setIsSendingCode(true)
    const result = await requestPasswordReset(resetEmail.trim().toLowerCase())
    setIsSendingCode(false)

    if (!result.success) {
      setResetError(result.message)
      return
    }

    setCodeSentAt(Date.now())
    setResetStep('code')
    setResetSuccess('Si la cuenta está registrada, enviaremos un código a su correo de recuperación. Revísalo y escribe el código aquí.')
  }

  const handleVerifyCode = async () => {
    setResetError('')
    setCodeValidMessage('')

    if (!/^\d{6}$/.test(enteredCode.trim())) {
      setResetError('Ingresa el código de 6 dígitos.')
      return
    }

    const elapsed = Date.now() - (codeSentAt || 0)
    if (elapsed > 5 * 60 * 1000) {
      setResetError('El código ha vencido. Solicita uno nuevo.')
      return
    }

    setIsVerifyingCode(true)
    try {
      const response = await verifyResetCode(resetEmail.trim().toLowerCase(), enteredCode.trim())
      if (!response.success) {
        setResetError(response.message)
        return
      }

      setResetStep('new-password')
      setResetLoginEmail(response.data?.loginEmail || '')
      setCodeValidMessage(response.message || 'Código válido. Elige una contraseña nueva.')
    } finally {
      setIsVerifyingCode(false)
    }
  }

  const handleResetPassword = async () => {
    setResetError('')
    if (resetPassword.length < 8) {
      setResetError('La contraseña debe tener al menos 8 caracteres.')
      return
    }
    if (resetPassword !== resetPasswordConfirm) {
      setResetError('Las contraseñas no coinciden.')
      return
    }

    setIsResettingPassword(true)
    try {
      const response = await recoverPassword(
        resetEmail.trim().toLowerCase(),
        enteredCode.trim(),
        resetPassword
      )
      if (!response.success) {
        setResetError(response.message)
        return
      }

      setResetStep('completed')
      setEmail(resetLoginEmail || resetEmail.trim().toLowerCase())
      setPassword('')
      setResetPassword('')
      setResetPasswordConfirm('')
      setCodeValidMessage('')
      setResetSuccess(response.message)
    } finally {
      setIsResettingPassword(false)
    }
  }

  return (
    <div className="container login-page">
      <div className="left-section">
        <div className="welcome-container">
          <div className="logo-container">
            <div className="circle-illustration">
              <img src="/recursos/logo.png" alt="Logo AgroGestión" />
            </div>
          </div>
          <div className="text-container">
            <h1>
              Bienvenido a
              <br />
              AgroGestión
            </h1>
            <p>Sistema de Gestión Agrícola</p>
          </div>
        </div>
      </div>

      <div className="right-section">
        <div className="login-card">
          <h2>Inicia sesión en AgroGestión</h2>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="email">Correo electrónico</label>
              <input
                type="email"
                id="email"
                name="email"
                placeholder="Ingrese su correo electrónico"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Contraseña</label>
              <div className="password-input-wrapper">
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  name="password"
                  placeholder="Ingrese su contraseña"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="toggle-password"
                  id="togglePassword"
                  title="Mostrar/ocultar contraseña"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  <svg
                    className="eye-icon-open"
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    stroke="currentColor"
                    strokeWidth="2"
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ display: showPassword ? 'none' : 'block' }}
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  <svg
                    className="eye-icon-closed"
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    stroke="currentColor"
                    strokeWidth="2"
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ display: showPassword ? 'block' : 'none' }}
                  >
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                </button>
              </div>
            </div>

            <button type="submit" className="login-btn" disabled={isLoading}>
              {isLoading ? 'Autenticando...' : 'Iniciar sesión'}
            </button>
          </form>

          <a href="#" className="forgot-password" onClick={handleOpenResetModal}>
            ¿Olvidaste tu contraseña?
          </a>

          {showResetModal && (
            <div className="reset-modal__overlay" role="presentation">
              <div
                className="reset-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="resetModalTitle"
              >
                <ModalCloseButton
                  className="modal-close-button--floating reset-password-modal-close"
                  onClose={handleCloseResetModal}
                />

                <header className="reset-modal__header">
                  <div
                    className={`reset-modal__icon ${resetStep === 'completed' ? 'reset-modal__icon--done' : ''}`}
                    aria-hidden="true"
                  >
                    {resetStep === 'completed' ? '✓' : '🔑'}
                  </div>
                  <h3 id="resetModalTitle">
                    {resetStep === 'completed' ? 'Contraseña actualizada' : 'Recuperar contraseña'}
                  </h3>
                  <p>
                    {resetStep === 'email' && 'Ingresa el correo con el que inicias sesión. Te enviaremos un código válido por 5 minutos.'}
                    {resetStep === 'code' && 'Revisa tu correo y escribe el código de 6 dígitos que te enviamos.'}
                    {resetStep === 'new-password' && 'Elige una contraseña nueva de al menos 8 caracteres.'}
                    {resetStep === 'completed' && 'Ya puedes iniciar sesión con tu nueva contraseña.'}
                  </p>
                </header>

                {resetStep !== 'completed' && (
                  <ol className="reset-modal__steps" aria-label="Pasos para recuperar la contraseña">
                    {[
                      { id: 'email', label: 'Correo' },
                      { id: 'code', label: 'Código' },
                      { id: 'new-password', label: 'Nueva contraseña' },
                    ].map((step, index, steps) => {
                      const currentIndex = steps.findIndex((item) => item.id === resetStep)
                      const state = index < currentIndex ? 'done' : index === currentIndex ? 'active' : 'pending'
                      return (
                        <li
                          key={step.id}
                          className={`reset-modal__step reset-modal__step--${state}`}
                          aria-current={state === 'active' ? 'step' : undefined}
                        >
                          <span className="reset-modal__step-dot">{state === 'done' ? '✓' : index + 1}</span>
                          <span className="reset-modal__step-label">{step.label}</span>
                        </li>
                      )
                    })}
                  </ol>
                )}

                {resetEmailAvailable === false ? (
                  <p className="reset-modal__message reset-modal__message--warning" role="status">
                    Si no recibes el código, contacta al administrador.
                  </p>
                ) : null}

                {resetStep === 'email' && (
                  <div className="reset-modal__body">
                    <div className="form-group">
                      <label htmlFor="resetEmail">Correo electrónico</label>
                      <input
                        id="resetEmail"
                        type="email"
                        autoComplete="email"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="Correo de inicio de sesión"
                      />
                    </div>
                    <button
                      type="button"
                      className="login-btn reset-modal__button"
                      onClick={handleSendResetCode}
                      disabled={isSendingCode}
                    >
                      {isSendingCode ? 'Enviando...' : 'Enviar código'}
                    </button>
                  </div>
                )}

                {resetStep === 'code' && (
                  <div className="reset-modal__body">
                    <div className="form-group">
                      <label htmlFor="resetCode">Código de 6 dígitos</label>
                      <input
                        id="resetCode"
                        className="reset-modal__code-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={enteredCode}
                        onChange={(e) => setEnteredCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="••••••"
                        maxLength={6}
                      />
                      <small className="reset-modal__hint">El código caduca 5 minutos después de ser enviado.</small>
                    </div>
                    <button
                      type="button"
                      className="login-btn reset-modal__button"
                      onClick={handleVerifyCode}
                      disabled={isVerifyingCode}
                    >
                      {isVerifyingCode ? 'Verificando...' : 'Verificar código'}
                    </button>
                  </div>
                )}

                {resetStep === 'new-password' && (
                  <div className="reset-modal__body">
                    <div className="form-group">
                      <label htmlFor="newResetPassword">Nueva contraseña</label>
                      <div className="password-input-wrapper">
                        <input
                          id="newResetPassword"
                          type={showResetPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          minLength={8}
                          value={resetPassword}
                          onChange={(e) => setResetPassword(e.target.value)}
                          placeholder="Mínimo 8 caracteres"
                        />
                        <PasswordVisibilityToggle
                          visible={showResetPassword}
                          label="nueva contraseña"
                          onToggle={() => setShowResetPassword((visible) => !visible)}
                        />
                      </div>
                    </div>
                    <div className="form-group">
                      <label htmlFor="confirmResetPassword">Confirmar nueva contraseña</label>
                      <div className="password-input-wrapper">
                        <input
                          id="confirmResetPassword"
                          type={showResetPasswordConfirm ? 'text' : 'password'}
                          autoComplete="new-password"
                          minLength={8}
                          value={resetPasswordConfirm}
                          onChange={(e) => setResetPasswordConfirm(e.target.value)}
                          placeholder="Repite la nueva contraseña"
                        />
                        <PasswordVisibilityToggle
                          visible={showResetPasswordConfirm}
                          label="confirmación de contraseña"
                          onToggle={() => setShowResetPasswordConfirm((visible) => !visible)}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      className="login-btn reset-modal__button"
                      onClick={handleResetPassword}
                      disabled={isResettingPassword}
                    >
                      {isResettingPassword ? 'Actualizando...' : 'Actualizar contraseña'}
                    </button>
                  </div>
                )}

                {resetError && (
                  <p className="reset-modal__message reset-modal__message--error" role="alert">{resetError}</p>
                )}
                {resetSuccess && (
                  <p className="reset-modal__message reset-modal__message--success" role="status">{resetSuccess}</p>
                )}
                {codeValidMessage && (
                  <p className="reset-modal__message reset-modal__message--success" role="status">{codeValidMessage}</p>
                )}

                {resetStep === 'completed' && (
                  <button
                    type="button"
                    className="login-btn reset-modal__button"
                    onClick={handleCloseResetModal}
                  >
                    Volver al inicio de sesión
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

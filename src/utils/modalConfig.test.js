import assert from 'node:assert/strict'
import test from 'node:test'
import { getModalConfig, MODAL_TYPES, normalizeModalTextFields, validateField, validateForm } from './modalConfig.js'

test('new user module selection defaults to Costos and requires at least one module', () => {
  const moduleField = getModalConfig(MODAL_TYPES.USUARIO).fields.find((field) => field.name === 'modulos')

  assert.deepEqual(moduleField.defaultValue, ['costos'])
  assert.equal(validateField(moduleField, ['inventario']), null)
  assert.equal(validateField(moduleField, ['costos', 'inventario']), null)
  assert.match(validateField(moduleField, []), /Módulos de acceso es requerido/)
})

test('user edit validates modules without requiring the create-only initial password', () => {
  const errors = validateForm(MODAL_TYPES.USUARIO, {
    nombre: 'Admin',
    apellidos: 'Usuario',
    correo: 'admin@example.com',
    rol: 'administrador',
    modulos: ['costos'],
    fincas: [],
    cultivos: [],
    contraseña: '',
  }, true)

  assert.equal(errors.contraseña, undefined)
  assert.equal(errors.modulos, undefined)
})

test('user edit offers an optional new password that is preserved exactly', () => {
  const fields = getModalConfig(MODAL_TYPES.USUARIO).fields
  const newPassword = fields.find((field) => field.name === 'nuevaContraseña')

  assert.equal(newPassword.editOnly, true)
  assert.equal(newPassword.required, false)
  assert.equal(validateField(newPassword, ''), null)
  assert.match(validateField(newPassword, 'corta'), /mínimo 8 caracteres/)
  assert.equal(normalizeModalTextFields({ nuevaContraseña: ' Valery999 ' }).nuevaContraseña, ' Valery999 ')

  const createErrors = validateForm(MODAL_TYPES.USUARIO, {
    nombre: 'Valery', apellidos: 'Usuario', correo: 'valery@example.com',
    contraseña: 'valery999', rol: 'trabajador', modulos: ['costos'],
  }, false)
  assert.equal(createErrors.nuevaContraseña, undefined)
})

test('user modal does not include a password recovery field', () => {
  const fieldNames = getModalConfig(MODAL_TYPES.USUARIO).fields.map((field) => field.name)

  assert.equal(fieldNames.includes('correoRecuperacion'), false)
})

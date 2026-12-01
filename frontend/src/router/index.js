import { createRouter, createWebHistory } from 'vue-router'

const PROFESORA_ALLOWED = ['/alumnas', '/pagos']

// El Dashboard (estadísticas del estudio) es solo de quien tiene ese permiso:
// Eugenia, la directora. No va con el rol. El servidor lo controla igual; esto
// es para no mostrar una pantalla que va a venir vacía.
const veEstadisticas = () => localStorage.getItem('ritmica_estadisticas') === '1'

function requireAuth(to, from, next) {
  const token = localStorage.getItem('ritmica_token')
  if (!token) return next('/login')
  const rol = localStorage.getItem('ritmica_rol')
  if (rol === 'profesora') {
    const allowed = PROFESORA_ALLOWED.some(p => to.path.startsWith(p))
    if (!allowed) return next('/alumnas')
  }
  if ((to.path.startsWith('/dashboard') || to.path.startsWith('/gastos')) && !veEstadisticas()) {
    return next('/alumnas')
  }
  next()
}

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: () => import('../views/LoginView.vue') },
    {
      path: '/',
      component: () => import('../views/AppLayout.vue'),
      beforeEnter: requireAuth,
      children: [
        { path: '', redirect: () => veEstadisticas() ? '/dashboard' : '/alumnas' },
        // beforeEnter propio: el del padre no se vuelve a correr al moverse
        // entre pantallas de adentro.
        { path: 'dashboard',   name: 'dashboard',   component: () => import('../views/DashboardView.vue'),
          beforeEnter: () => veEstadisticas() || '/alumnas' },
        { path: 'alumnas',     name: 'alumnas',     component: () => import('../views/AlumnasView.vue') },
        { path: 'alumnas/:id', name: 'alumna',      component: () => import('../views/AlumnaDetalleView.vue') },
        { path: 'pagos',       name: 'pagos',       component: () => import('../views/PagosView.vue') },
        { path: 'caja',        name: 'caja',        component: () => import('../views/CajaView.vue') },
        { path: 'profesoras',     name: 'profesoras',       component: () => import('../views/ProfesorasView.vue') },
        { path: 'profesoras/:id', name: 'profesora-detalle', component: () => import('../views/ProfesoraDetalleView.vue') },
        { path: 'sedes',       name: 'sedes',       component: () => import('../views/SedesView.vue') },
        { path: 'actividades', name: 'actividades', component: () => import('../views/ActividadesView.vue') },
        { path: 'grupos',     name: 'grupos',      component: () => import('../views/ActividadesView.vue') },
        { path: 'usuarios',    name: 'usuarios',    component: () => import('../views/UsuariosView.vue') },
        { path: 'sueldos',     name: 'sueldos',     component: () => import('../views/SueldosView.vue') },
        // Los gastos del estudio son de la dirección, como el Dashboard
        { path: 'gastos',      name: 'gastos',      component: () => import('../views/GastosView.vue'),
          beforeEnter: () => veEstadisticas() || '/alumnas' },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior() { return { top: 0 } },
})

export default router

import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'today', component: () => import('./views/TodayView.vue') },
    { path: '/add', name: 'add', component: () => import('./views/AddView.vue') },
    { path: '/scan', name: 'scan', component: () => import('./views/ScanView.vue') },
    { path: '/foods', name: 'foods', component: () => import('./views/FoodsView.vue') },
    { path: '/foods/new', name: 'food-new', component: () => import('./views/FoodFormView.vue') },
    { path: '/foods/:id', name: 'food-edit', component: () => import('./views/FoodFormView.vue'), props: true },
    { path: '/meals/new', name: 'meal-new', component: () => import('./views/MealFormView.vue') },
    { path: '/meals/:id', name: 'meal-edit', component: () => import('./views/MealFormView.vue'), props: true },
    { path: '/trends', name: 'trends', component: () => import('./views/TrendsView.vue') },
    // Old installs may still have the previous tab's URL open
    { path: '/weight', redirect: '/trends' },
    { path: '/settings', name: 'settings', component: () => import('./views/SettingsView.vue') },
  ],
})

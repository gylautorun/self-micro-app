import Vue from 'vue';
import VueRouter from 'vue-router';
import VueApp from './pages/page2.vue';

Vue.use(VueRouter);

const routes = [
  {
    path: '/',
    redirect: '/home'
  },
  {
    path: '/home',
    name: 'vue2',
    component: VueApp,
  },
  {
    path: '*',
    redirect: '/home'
  }
];

export default routes;

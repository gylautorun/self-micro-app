import Vue from 'vue';
import VueRouter from 'vue-router';
import ReactApp from './pages/page1.vue';
import VueApp from './pages/page2.vue';

Vue.use(VueRouter);

const routes = [
  {
    path: '/',
    redirect: '/vue2/'
  },
  {
    path: '/react17/*',
    name: 'react17',
    component: ReactApp,
  },
  {
    path: '/vue2/*',
    name: 'vue2',
    component: VueApp,
  },
  {
    path: '*',
    redirect: '/vue2/'
  }
];

export default routes;

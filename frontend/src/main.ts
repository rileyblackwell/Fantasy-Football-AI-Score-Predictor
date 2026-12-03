import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import RankingsView from './views/RankingsView.vue'
import './style.css'

const DEFAULT_DESCRIPTION =
  'AI-powered weekly fantasy football projections for every NFL QB, RB, WR, TE and team defense, graded against real results.'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'rankings',
      component: RankingsView,
      meta: {
        title: 'Weekly Projections',
        description: 'Weekly AI fantasy football projections, floor-ceiling ranges, and rankings for every NFL QB, RB, WR, TE, and D/ST.',
      },
    },
    {
      path: '/players/:id',
      name: 'player',
      component: () => import('./views/PlayerView.vue'),
      meta: {
        title: 'Player',
        description: 'Weekly fantasy football projection, 80% floor-ceiling range, interactive score chart, and game log.',
      },
    },
    {
      path: '/start-sit',
      name: 'start-sit',
      component: () => import('./views/StartSitView.vue'),
      meta: {
        title: 'Start/Sit',
        description: 'Compare up to four NFL players side by side with weekly AI projections, floor-ceiling spreads, and recent form.',
      },
    },
    {
      path: '/trade',
      name: 'trade',
      component: () => import('./views/TradeView.vue'),
      meta: {
        title: 'Trade Analyzer',
        description: 'Evaluate fantasy football trades with rest-of-season projections, week-by-week balance charts, and playoff schedules.',
      },
    },
    {
      path: '/waivers',
      name: 'waivers',
      component: () => import('./views/WaiverWireView.vue'),
      meta: {
        title: 'Waiver Wire',
        description: 'Spot fantasy football waiver wire targets with rising snap share and target usage before box scores catch up.',
      },
    },
    {
      path: '/about',
      name: 'about',
      component: () => import('./views/AboutView.vue'),
      meta: {
        title: 'How It Works',
        pprOnly: true,
        description: 'Learn how our LightGBM fantasy football model uses box scores, usage trends, Vegas lines, and matchups.',
      },
    },
    {
      path: '/accuracy',
      name: 'accuracy',
      component: () => import('./views/AccuracyView.vue'),
      meta: {
        title: 'Scorecard',
        pprOnly: true,
        description: 'Transparent week-by-week accuracy scorecard grading every fantasy football projection against real box scores.',
      },
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

function setMeta(attr: 'name' | 'property', key: string, content: string) {
  const el = document.querySelector(`meta[${attr}="${key}"]`)
  if (el) el.setAttribute('content', content)
}

router.afterEach((to) => {
  const page = to.meta.title as string | undefined
  const title = page ? `${page} · Fantasy Football Score Predictor` : 'Fantasy Football Score Predictor'
  const description = (to.meta.description as string | undefined) ?? DEFAULT_DESCRIPTION
  document.title = title
  setMeta('name', 'description', description)
  setMeta('property', 'og:title', title)
  setMeta('property', 'og:description', description)
  setMeta('name', 'twitter:title', title)
  setMeta('name', 'twitter:description', description)
})

createApp(App).use(router).mount('#app')

// The free Render plan puts the API to sleep after 15 minutes without requests, and the
// first request after that can take up to a minute. Without a hint, visitors would think
// the site is broken, so:
// 1. ping the API as soon as the site loads, to start waking it while the visitor looks around;
// 2. if any request takes longer than a few seconds, show a "waking up" message until it answers.
import axios from 'axios'
import toast from 'react-hot-toast'
import { API_URL } from './api'

const SLOW_AFTER_MS = 3000
const TOAST_ID = 'waking-server'
let pending = 0
let timer = null

function started() {
  pending += 1
  if (pending === 1) {
    timer = setTimeout(() => {
      toast.loading('Waking up the server. On the free plan this can take up to a minute…', { id: TOAST_ID })
    }, SLOW_AFTER_MS)
  }
}

function finished() {
  pending = Math.max(0, pending - 1)
  if (pending === 0) {
    clearTimeout(timer)
    toast.dismiss(TOAST_ID)
  }
}

export function setUpServerWakeUp() {
  // Only the deployed site talks to a separate (sleeping) server; locally there is nothing to wake.
  if (!API_URL) return

  axios.interceptors.request.use((config) => {
    started()
    return config
  })
  axios.interceptors.response.use(
    (response) => {
      finished()
      return response
    },
    (error) => {
      finished()
      return Promise.reject(error)
    }
  )

  axios.get('/api').catch(() => {})
}

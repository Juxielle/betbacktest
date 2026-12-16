import http from 'k6/http'
import {check,sleep} from 'k6'
export const options={
 stages:[{duration:'15s',target:5},{duration:'30s',target:20},{duration:'10s',target:0}],
 thresholds:{http_req_failed:['rate<0.01'],http_req_duration:['p(95)<500'],checks:['rate>0.99']}
}
export default function(){
 const response=http.get('http://127.0.0.1:8000/api/v1/matches')
 check(response,{'match list':r=>r.status===200&&Array.isArray(r.json('data'))})
 sleep(1)
}

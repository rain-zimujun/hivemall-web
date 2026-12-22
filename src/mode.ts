// 接口模式只走 Java。服务不可用时提示重试，绝不静默切回样例数据。
export const demo = import.meta.env.MODE !== 'api'
export const simulatedPayment = demo || import.meta.env.VITE_ALLOW_SIMULATED_PAYMENT === 'true'

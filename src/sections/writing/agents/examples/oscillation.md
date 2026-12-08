---
title: 从恢复力理解等离子体振荡
date: '2026-12-06'
category: research
slug: oscillation
---
## 从物理现象出发

设电子质量为 $m_e$，电子密度为 $n_e$。在冷等离子体、小扰动等近似下，电子等离子体振荡的角频率为

$$
\omega_p=\sqrt{\frac{n_e e^2}{\varepsilon_0 m_e}}
$$

## 场的计算

一维静电场中，电场与电势的关系为

$$
\begin{aligned}
E &= -\frac{\mathrm d\varphi}{\mathrm dx}\\
\frac{\mathrm dE}{\mathrm dx} &= \frac{\rho}{\varepsilon_0}
\end{aligned}
$$

### 自由漂移示意

```python
import numpy as np

def drift(x, v, dt, length):
    # 周期边界下的自由漂移
    return np.mod(x + v * dt, length)
```

| 参数 | 含义 |
| --- | --- |
| $x$ | 位置 |
| $v$ | 速度 |
| $\Delta t$ | 时间步长 |

> [!tip]- 关于示例
> 自由漂移仅演示代码排版，不是完整的等离子体振荡仿真。

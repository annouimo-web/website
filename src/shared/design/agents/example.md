## 理解与表达

从熟悉的现象出发，提出问题，再逐步形成新的认识。文字、图解和代码都可以成为理解的工具，但不必为了使用工具而增加不必要的复杂度。

> 在实际使用中检验认识，并允许它继续改变。

> [!note] 说明
> 这是普通提示块的样式示例，正文与提示保持一致的阅读节奏。

## 实践与验证

### 数学公式

设电子质量为 $m_e$，电子密度为 $n_e$，等离子体振荡的角频率为

$$
\omega_p=\sqrt{\frac{n_e e^2}{\varepsilon_0 m_e}}
$$

由电势和高斯定律可得

$$
\begin{aligned}
E &= -\frac{\mathrm d\varphi}{\mathrm dx}\\
\frac{\mathrm dE}{\mathrm dx} &= \frac{\rho}{\varepsilon_0}
\end{aligned}
$$

矩阵：

$$
\begin{pmatrix} a & b \\ c & d \end{pmatrix}
\begin{pmatrix} x \\ y \end{pmatrix}
=
\begin{pmatrix} u \\ v \end{pmatrix}
$$

### 代码

行内代码：`dt` 表示时间步长。

```python
import numpy as np

def drift(x, v, dt, length):
    # 周期边界下的自由漂移
    return np.mod(x + v * dt, length)

position = drift(position, velocity, 0.01, L)
```

### 表格与列表

| 参数 | 含义 |
| --- | --- |
| `dt` | 时间步长 |
| `velocity` | 速度 |

- 使用实际 Markdown 文件。
- 在静态构建阶段渲染公式和代码。
- 检查浅色、深色与窄屏阅读效果。

> [!tip]- 补充说明
> 折叠提示沿用旧工程的 Obsidian Callout 语法。

[返回预览顶部](#top)

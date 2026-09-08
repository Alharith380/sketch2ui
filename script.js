const canvas = document.getElementById('sketchCanvas');
const ctx = canvas.getContext('2d');
let isDrawing = false;
let lastX = 0;
let lastY = 0;
let strokes = [];
let currentStroke = [];

function initCanvas() {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    
    canvas.addEventListener('mousedown', startDrawing);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', stopDrawing);
    canvas.addEventListener('mouseout', stopDrawing);
    
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#000000';
}

function resizeCanvas() {
    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    redrawStrokes();
}

function startDrawing(e) {
    isDrawing = true;
    [lastX, lastY] = getMousePos(canvas, e);
    currentStroke = [{x: lastX, y: lastY}];
}

function draw(e) {
    if (!isDrawing) return;
    
    const [x, y] = getMousePos(canvas, e);
    
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(x, y);
    ctx.stroke();
    
    currentStroke.push({x, y});
    [lastX, lastY] = [x, y];
}

function stopDrawing() {
    if (isDrawing) {
        isDrawing = false;
        if (currentStroke.length > 1) {
            strokes.push([...currentStroke]);
        }
    }
}

function getMousePos(canvas, evt) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    return [
        (evt.clientX - rect.left) * scaleX,
        (evt.clientY - rect.top) * scaleY
    ];
}

function clearCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    strokes = [];
    document.getElementById('codeOutput').value = '';
    document.getElementById('previewFrame').src = 'about:blank';
}

function undoLastStroke() {
    if (strokes.length === 0 && currentStroke.length > 0) {
        currentStroke = [];
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        redrawStrokes();
    } else if (strokes.length > 0) {
        strokes.pop();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        redrawStrokes();
    }
}

function redrawStrokes() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    strokes.forEach(stroke => {
        if (stroke.length < 2) return;
        
        ctx.beginPath();
        ctx.moveTo(stroke[0].x, stroke[0].y);
        
        for (let i = 1; i < stroke.length; i++) {
            ctx.lineTo(stroke[i].x, stroke[i].y);
        }
        
        ctx.stroke();
    });
    
    if (currentStroke.length > 1) {
        ctx.beginPath();
        ctx.moveTo(currentStroke[0].x, currentStroke[0].y);
        
        for (let i = 1; i < currentStroke.length; i++) {
            ctx.lineTo(currentStroke[i].x, currentStroke[i].y);
        }
        
        ctx.stroke();
    }
}

function saveApiKey() {
    const apiKey = document.getElementById('apiKeyInput').value;
    localStorage.setItem('googleApiKey', apiKey);
    alert('تم حفظ مفتاح Google AI Studio API بنجاح!');
}

async function generateHTML() {
    if (strokes.length === 0) {
        showMessage('الرجاء رسم مخطط قبل توليده', 'error');
        return;
    }

    const apiKey = localStorage.getItem('googleApiKey') || document.getElementById('apiKeyInput').value;
    if (!apiKey) {
        showMessage('الرجاء إدخال مفتاح Google AI Studio API', 'error');
        return;
    }

    showMessage('جاري معالجة الرسم...', 'loading');

    try {
        const imageData = canvas.toDataURL('image/png').split(',')[1];
        
        const requestBody = {
            contents: [{
                parts: [
                    {
                        text: "Convert this UI sketch into clean, semantic, responsive HTML and CSS. Provide only valid HTML and CSS code without any explanations. Use modern CSS practices including Flexbox/Grid for layout, semantic HTML elements, and ensure accessibility with proper ARIA attributes where needed. Make sure the design is responsive and works well on different screen sizes. The design should be RTL (right-to-left) compatible since this is for Arabic interface."
                    },
                    {
                        inline_data: {
                            mime_type: "image/png",
                            data: imageData
                        }
                    }
                ]
            }]
        };
        
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`API error: ${response.status} - ${JSON.stringify(errorData)}`);
        }

        const data = await response.json();
        const aiResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;

        if (!aiResponse) {
            throw new Error('لم يتم تلقي استجابة صحيحة من الذكاء الاصطناعي');
        }

        document.getElementById('codeOutput').value = aiResponse;
        showMessage('تم توليد الكود بنجاح!', 'success');

        updatePreview(aiResponse);

    } catch (error) {
        console.error('خطأ في توليد HTML:', error);
        showMessage(`حدث خطأ أثناء توليد الكود: ${error.message}`, 'error');
    }
}

function updatePreview(htmlCode) {
    const frame = document.getElementById('previewFrame');
    const doc = frame.contentDocument || frame.contentWindow.document;
    
    const fullPage = `
        <!DOCTYPE html>
        <html lang="ar" dir="rtl">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>معاينة UI</title>
            <style>
                body { 
                    margin: 0; 
                    padding: 20px; 
                    font-family: Arial, sans-serif;
                }
                ${extractCSS(htmlCode)}
            </style>
        </head>
        <body>
            ${extractHTML(htmlCode)}
        </body>
        </html>
    `;
    
    doc.open();
    doc.write(fullPage);
    doc.close();
}

function extractCSS(responseText) {
    const cssMatch = responseText.match(/<style>([\s\S]*?)<\/style>/i);
    if (cssMatch) {
        return cssMatch[1];
    }
    
    const cssBlock = responseText.match(/([a-zA-Z0-9\s{}:;.,#\-_[\]()\n\t]+)\s*{/g);
    if (cssBlock) {
        return responseText.substring(responseText.indexOf(cssBlock[0]));
    }
    
    return '';
}

function extractHTML(responseText) {
    let cleanHtml = responseText.replace(/<style>[\s\S]*?<\/style>/gi, '');
    cleanHtml = cleanHtml.replace(/<html>[\s\S]*?<body>/i, '');
    cleanHtml = cleanHtml.replace(/<\/body>[\s\S]*<\/html>/i, '');
    
    return cleanHtml.trim();
}

function copyToClipboard() {
    const codeArea = document.getElementById('codeOutput');
    codeArea.select();
    document.execCommand('copy');
    showMessage('تم نسخ الكود إلى الحافظة!', 'success');
}

function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    
    document.querySelectorAll('.tab').forEach(tab => {
        tab.classList.remove('active');
    });
    
    document.getElementById(`${tabName}Tab`).classList.add('active');
    event.target.classList.add('active');
}

function showMessage(message, type) {
    const statusDiv = document.getElementById('statusMessage');
    statusDiv.textContent = message;
    statusDiv.className = `status ${type}`;
    
    if (type !== 'loading') {
        setTimeout(() => {
            statusDiv.className = 'status loading';
            statusDiv.style.display = 'none';
        }, 3000);
    } else {
        statusDiv.style.display = 'block';
    }
}

window.onload = initCanvas;
// utils/cloudinary.js - Secure Configuration
const cloudinary = require('cloudinary').v2;

// Use environment variables for security
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dgsphdhns',
    api_key: process.env.CLOUDINARY_API_KEY || '346587948248535',
    api_secret: process.env.CLOUDINARY_API_SECRET || 'FxPFTX4kqmm39zta1zY6zEIqypM',
    secure: true // Always use HTTPS
});

// Test connection function
const testConnection = async () => {
    try {
        const result = await cloudinary.api.ping();
        console.log('Cloudinary connection successful:', result);
        return true;
    } catch (error) {
        console.error('Cloudinary connection failed:', error);
        return false;
    }
};

// Enhanced deletion with retry logic
const deleteResource = async (publicId, options = {}) => {
    const maxRetries = 3;
    let attempt = 0;
    
    const defaultOptions = {
        resource_type: 'image',
        invalidate: true,
        ...options
    };
    
    while (attempt < maxRetries) {
        try {
            console.log(`Deleting ${publicId} (attempt ${attempt + 1}/${maxRetries})`);
            
            const result = await cloudinary.uploader.destroy(publicId, defaultOptions);
            
            // Log the actual response for debugging
            console.log(`Cloudinary response for ${publicId}:`, JSON.stringify(result, null, 2));
            
            // Check if deletion was successful
            if (result.result === 'ok') {
                console.log(`✅ Successfully deleted: ${publicId}`);
                return { success: true, result };
            } else if (result.result === 'not found') {
                console.log(`⚠️ File not found (already deleted?): ${publicId}`);
                return { success: true, result, warning: 'File not found' };
            } else {
                console.log(`❌ Unexpected result for ${publicId}: ${result.result}`);
                return { success: false, result, error: `Unexpected result: ${result.result}` };
            }
            
        } catch (error) {
            attempt++;
            console.error(`Attempt ${attempt} failed for ${publicId}:`, error.message);
            
            if (attempt >= maxRetries) {
                return { 
                    success: false, 
                    error: error.message,
                    attempts: attempt 
                };
            }
            
            // Wait before retry (exponential backoff)
            await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));
        }
    }
};

// Get resource info for debugging
const getResourceInfo = async (publicId, resourceType = 'image') => {
    try {
        const result = await cloudinary.api.resource(publicId, { 
            resource_type: resourceType 
        });
        return result;
    } catch (error) {
        console.error(`Failed to get info for ${publicId}:`, error.message);
        return null;
    }
};

function extractCloudinaryPublicId(url) {
    if (!url || typeof url !== 'string') return null;
    // Remove query params
    const cleanUrl = url.split('?')[0];
    // Try to match versioned and non-versioned URLs
    const patterns = [
        /\/upload\/v\d+\/(.+?)(?:\.[a-zA-Z0-9]+)?$/,
        /\/upload\/(.+?)(?:\.[a-zA-Z0-9]+)?$/
    ];
    for (const pattern of patterns) {
        const match = cleanUrl.match(pattern);
        if (match && match[1]) return decodeURIComponent(match[1]);
    }
    return null;
}

function getResourceTypeFromUrl(url) {
    if (!url || typeof url !== 'string') return 'image';
    if (url.includes('/image/upload/')) return 'image';
    if (url.includes('/video/upload/')) return 'video';
    if (url.includes('/raw/upload/')) return 'raw';
    // Fallback to extension
    const ext = url.split('.').pop()?.toLowerCase();
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'ico'].includes(ext)) return 'image';
    if (['mp4', 'mov', 'avi', 'mkv', 'webm', 'flv', '3gp'].includes(ext)) return 'video';
    if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'json', 'xml'].includes(ext)) return 'raw';
    return 'image';
}

// A resume can live as an image or a raw file. Destroy both types so a
// JPEG replaced by a PDF (or the reverse) does not leave the old asset.
async function deleteOwnedAsset(publicId, url) {
    const preferred = getResourceTypeFromUrl(url);
    const types = preferred === 'raw' ? ['raw', 'image'] : ['image', 'raw'];
    const results = [];
    for (const resourceType of types) {
        results.push(await deleteResource(publicId, { resource_type: resourceType }));
    }
    return results;
}

module.exports = {
    cloudinary,
    testConnection,
    deleteResource,
    deleteOwnedAsset,
    getResourceInfo,
    extractCloudinaryPublicId,
    getResourceTypeFromUrl
};
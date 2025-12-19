const axios = require("axios");

const fetchProductQuery = `
  query fetchProducts($cursor: String) {
    locations(first: 10) {
      edges {
        node {
          id
          name
        }
      }
    }
    products(first: 100, after: $cursor) {
      pageInfo {
        hasNextPage
      }
      edges {
        cursor
        node {
          id
          title
          handle
          description
          descriptionHtml
          productType
          status
          tags
          totalInventory
          vendor
          createdAt
          updatedAt
          publishedAt
          metafield(namespace: "shopify", key: "target-gender") {
            type
            references(first: 10) {
              edges {
                node {
                  ... on Metaobject {
                    id
                    type
                    fields {
                      key
                      value
                    }
                  }
                }
              }
            }
          }
          seo { title description }
          options { id name values }
          variants(first: 10) {
            edges {
              node {
                id
                title
                sku
                price
                compareAtPrice
                inventoryQuantity
                image {
                    id
                    altText
                    originalSrc
                }
                inventoryItem {
                  id
                  inventoryLevels(first: 10) {
                    edges {
                      node {
                        location {
                          id
                          name
                        }
                      }
                    }
                  }
                }
                selectedOptions { name value }
              }
            }
          }
          images(first: 10) {
            edges {
              node {
                id
                altText
                originalSrc
                width
                height
              }
            }
          }
        }
      }
    }
  }
`;

async function callShopifyGraphQL(SHOPIFY_API_URL, ACCESS_TOKEN) {
  try {
    let hasNextPage = true;
    let cursor = null;
    let allProducts = [];

    while (hasNextPage) {
      const response = await axios.post(
        SHOPIFY_API_URL,
        {
          query: fetchProductQuery,
          variables: { cursor },
        },
        {
          headers: {
            "Content-Type": "application/json",
            "X-Shopify-Access-Token": ACCESS_TOKEN,
          },
        }
      );

      const productsData = response.data.data.products;
      const edges = productsData.edges;

      // Add products into array
      allProducts.push(...edges.map((e) => e.node));

      // Update pagination
      hasNextPage = productsData.pageInfo.hasNextPage;
      cursor = edges.length ? edges[edges.length - 1].cursor : null;

      console.log("Fetched batch, next page:", hasNextPage);
    }

    return allProducts;
  } catch (error) {
    return error;
  }
}

module.exports = {
  callShopifyGraphQL,
};

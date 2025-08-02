import { response } from "express";
import orderModel from "../models/Order.js";
import productModel from "../models/ProductModel.js";
import userModel from "../models/userModel.js";
import stripe from "stripe"
export const placeOrderCOD = async (req, res) => {
    try {
        const { userId, items, address } = req.body;

        // Basic validation
        if (!userId || !address || !Array.isArray(items) || items.length === 0) {
            return res.json({ success: false, message: "Invalid data provided." });
        }

        let amount = 0;

        for (const item of items) {
            if (!item.product || isNaN(item.quantity) || Number(item.quantity) <= 0)
 {
                return res.json({
                    success: false,
                    message: `Invalid item data: product ID or quantity missing/invalid.`,
                });
            }

            const product = await productModel.findById(item.product);
            if (!product) {
                return res.json({
                    success: false,
                    message: `Product not found with ID: ${item.product}`,
                });
            }

            amount += product.offerPrice * item.quantity;
        }

        // Create order
        const newOrder = await orderModel.create({
            userId,
            items,
            amount,
            address,
            paymentType: "COD",
        });

        return res.json({
            success: true,
            message: "Order placed successfully!",
            order: newOrder,
        });
    } catch (error) {
        return res.json({ success: false, message: error.message });
    }
};




//place order online /api/order/stripe
export const placeOrderOnline = async (req, res)=>{
    try {
        const { userId, items, address } = req.body;


        const {origin} =req.headers;

        console.log("userId:", userId)
        console.log("address:", address)
        console.log("items:", items)
        if (!Array.isArray(items)) console.log("items is not an array:", items);
if (items.length === 0) console.log("items array is empty");


        // Basic validation
        if (!userId || !address || !Array.isArray(items) || items.length === 0) {
            return res.json({ success: false, message: "Invalid data provided." });
        }

        let productData = []

        let amount = 0;

        for (const item of items) {
            if (!item.product || isNaN(item.quantity) || Number(item.quantity) <= 0)
 {
                return res.json({
                    success: false,
                    message: `Invalid item data: product ID or quantity missing/invalid.`,
                });
            }

            const product = await productModel.findById(item.product);
            if (!product) {
                return res.json({
                    success: false,
                    message: `Product not found with ID: ${item.product}`,
                });
            }

            productData.push({
                name: product.name,
                price: product.offerPrice,
                quantity: item.quantity //potentialerror
            })

            amount += product.offerPrice * item.quantity;
        }

        // Create order
        const order = await orderModel.create({
            userId,
            items,
            amount,
            address,
            paymentType: "Online",
        });


        //stripe gateway initializing
        const stripeInstance = new stripe(process.env.STRIPE_SECRET_KEY)


        //create line items for stripe
        const line_items = productData.map((item)=>{
            return {



                price_data:{
                    currency: "usd",
                    product_data : {
                        name:  item.name,

                    },
                    unit_amount: Math.round(item.price * 100)


                },
                quantity: item.quantity,

            }
        })


        // create session
        const session = await stripeInstance.checkout.sessions.create({
            line_items,
            mode: "payment",
            success_url: `${origin}/loader?next=myorders`,
            cancel_url: `${origin}/cart`,
            metadata: {
                orderId: order._id.toString(),
                userId,
            }
        })

        return res.json({
            success: true,
            url: session.url
        });
    } catch (error) {
        return res.json({ success: false, message: error.message });
    }
}
//Stripe webhook to verify payment action:/stripe
export const stripeWebHooks = async(req, res)=>{
    //stripe gateway initialize
    const stripeInstance = new stripe(process.env.STRIPE_SECRET_KEY);
    const sig = request.headers["stripe-signature"];


    let event;
    try {
        event = stripeInstance.webhooks.constructEvent(
            req.body,
            sig, 
            process.env.STRIPE_WEBHOOK_SECRET

        );

    } catch (error) {
        response.status(400).send(`WebHook Error ${error.message}`)
    }
    //handle event

    switch (event.type) {
        case "payment_intent.succeeded":{
            const paymentIntent = event.data.object;
            const paymentIntentId = paymentIntent.id;

            //Getting Session MetaData
            const session = await stripeInstance.checkout.sessions.list({
                payment_intent: paymentIntentId
            });

            const { orderId, userId } = session.data[0].metadata;

            //mark payment as paid
            await orderModel.findByIdAndUpdate(orderId, {isPaid : true})

            //clear cart data
            await userModel.findByIdAndUpdate(userId, {cartItems: {}});

            break;

        }
        case "payment_intent.payment_failed":{
            const paymentIntent = event.data.object;
            const paymentIntentId = paymentIntent.id;

            //Getting Session MetaData
            const session = await stripeInstance.checkout.sessions.list({
                payment_intent: paymentIntentId
            });

            const { orderId } = session.data[0].metadata;
            await orderModel.findByIdAndDelete(orderId);

            break;
        }
            
            
    
        default:
            console.error(`Unhandled event type ${event.type}`)
            break;
    }
    res.json({received: true})
}

//All order details for seller or admin
//get order by user id
export const getOrderByUserId = async(req, res) => {
    try {
        const { userId } = req.body;
        console.log("kkkgggff")

        // So it finds orders by the current user that were either COD or already paid online.
        const orders = await orderModel.find({
            userId, $or : [{paymentType: "COD"},
                {isPaid: true}
            ]
        }).populate("items.product address").sort({
            createdAt: -1 //descending order
        })

        


        res.json({success: true, orders})


    } catch (error) {
        res.json({success: false, message: error.message})
    }
}

//         .populate("items.product address")
//          This tells Mongoose to replace the ObjectIDs in:

//          items.product → likely references to a Product model

//          address → likely a reference to an Address model

//          with the actual documents from those collections. So you get full product and address info instead of just IDs.




//getAllordersforADMIN or Seller
export const getAllOrders = async(req, res) => {
    try {

        // So it finds orders by the current user that were either COD or already paid online.
        const orders = await orderModel.find({
            $or : [{paymentType: "COD"},
                {isPaid: true}
            ]
        }).populate("items.product address").sort({
            createdAt: -1 //descending order
        })
        res.json({success: true, orders})


    } catch (error) {
        res.json({success: false, message: error.message})
    }
}







